import { CostExplorerClient, GetCostAndUsageCommand } from "@aws-sdk/client-cost-explorer";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

// Cost Explorer is only available in us-east-1
const ce = new CostExplorerClient({ region: "us-east-1" });
const s3 = new S3Client({});

const TAG_KEY = "GameServerId";
const MONTHS = 4;

const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** Start of the month (MONTHS - 1) ago through tomorrow (End is exclusive) */
function period() {
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTHS - 1), 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    return { Start: iso(start), End: iso(end) };
}

/** Cost Explorer returns tag keys as "GameServerId$<value>", empty value = untagged */
const tagValue = (key) => key.substring(key.indexOf("$") + 1) || "untagged";

async function query(extra, metric) {
    const results = [];
    let nextToken;
    do {
        const response = await ce.send(new GetCostAndUsageCommand({
            TimePeriod: period(),
            Granularity: "MONTHLY",
            Metrics: [metric],
            GroupBy: [{ Type: "TAG", Key: TAG_KEY }],
            NextPageToken: nextToken,
            ...extra,
        }));
        results.push(...response.ResultsByTime);
        nextToken = response.NextPageToken;
    } while (nextToken);
    return results;
}

/** Converts Cost Explorer results to { months: [...], series: { tag: [value per month] } } */
function toSeries(results, metric) {
    const months = results.map(r => r.TimePeriod.Start.substring(0, 7));
    const series = {};
    results.forEach((r, i) => {
        r.Groups.forEach(g => {
            const tag = tagValue(g.Keys[0]);
            series[tag] ??= new Array(months.length).fill(0);
            series[tag][i] += parseFloat(g.Metrics[metric].Amount);
        });
    });
    return { months, series };
}

const round = (n) => Math.round(n * 100) / 100;

export const handler = async () => {
    const costResults = await query({}, "UnblendedCost");
    // EC2 running hours, i.e. "game time". Spot and on-demand usage types are both in this group
    const hourResults = await query({
        Filter: { Dimensions: { Key: "USAGE_TYPE_GROUP", Values: ["EC2: Running Hours"] } },
    }, "UsageQuantity");

    const cost = toSeries(costResults, "UnblendedCost");
    const hours = toSeries(hourResults, "UsageQuantity");

    const servers = {};
    for (const [tag, values] of Object.entries(cost.series)) {
        servers[tag] ??= {};
        servers[tag].cost = values.map(round);
    }
    for (const [tag, values] of Object.entries(hours.series)) {
        servers[tag] ??= {};
        servers[tag].hours = values.map(round);
    }

    const body = {
        generated: new Date().toISOString(),
        currency: "USD",
        months: cost.months,
        servers,
    };

    await s3.send(new PutObjectCommand({
        Bucket: process.env.BUCKET,
        Key: process.env.KEY,
        Body: JSON.stringify(body),
        ContentType: "application/json",
        CacheControl: "no-cache, no-store, must-revalidate",
    }));

    console.log("Wrote stats", JSON.stringify(body));
    return body;
};
