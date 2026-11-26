package ax.dkarlsso.game_management.features;

import ax.dkarlsso.game_management.GameServerStack;
import lombok.Getter;
import org.jetbrains.annotations.NotNull;
import software.amazon.awscdk.Stack;
import software.amazon.awscdk.services.ec2.Peer;
import software.amazon.awscdk.services.ec2.Port;

import java.util.List;

/**
 * Runs a tiny read-only HTTP status API on the instance itself.
 * <p>
 * {@code GET http://<host>:<port>/status} returns {@code {status, players, maxPlayers, uptimeMinutes}}.
 * <ul>
 *   <li>No answer: instance is stopped (or still booting)</li>
 *   <li>{@code status: "starting"}: instance is up but the game does not answer queries yet</li>
 *   <li>{@code status: "running"}: game answers queries</li>
 * </ul>
 * Requires the node/gamedig install done in the base startup script.
 */
public final class StatusApiFeature implements Feature {

    public static final int PORT = 8080;

    @Getter
    private final int port = PORT;

    private static final String SERVER_SCRIPT = """
            const http = require('http');
            const fs = require('fs');
            const { execFile } = require('child_process');
            const GAME_ID = process.env.GAME_ID;
            const IP = process.env.IP;
            const CACHE_MS = 10000;
            let cache = { time: 0, body: null };

            function uptimeMinutes() {
              return Math.floor(parseFloat(fs.readFileSync('/proc/uptime', 'utf8')) / 60);
            }

            function query(callback) {
              if (Date.now() - cache.time < CACHE_MS && cache.body) {
                return callback(cache.body);
              }
              execFile('gamedig', ['--type', GAME_ID, IP], { timeout: 8000 }, (err, out) => {
                let body;
                try {
                  if (err) throw err;
                  const info = JSON.parse(out);
                  const players = info.numplayers ?? (info.players ? info.players.length : 0);
                  body = { status: 'running', players: players, maxPlayers: info.maxplayers ?? null };
                } catch (e) {
                  body = { status: 'starting', players: 0, maxPlayers: null };
                }
                body.uptimeMinutes = uptimeMinutes();
                cache = { time: Date.now(), body: body };
                callback(body);
              });
            }

            http.createServer((req, res) => {
              const headers = {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*',
                'Cache-Control': 'no-store'
              };
              if (req.method !== 'GET' || !req.url.startsWith('/status')) {
                res.writeHead(404, headers);
                return res.end('{}');
              }
              query(body => {
                res.writeHead(200, headers);
                res.end(JSON.stringify(body));
              });
            }).listen(%PORT%);
            """;

    @Override
    public void apply(@NotNull Stack stack, GameServerStack gameServerStack, List<String> availabilityZones) {
        gameServerStack.getSecurityGroup().addIngressRule(Peer.anyIpv4(), Port.tcp(port), "Game status API");

        var script = SERVER_SCRIPT.replace("%PORT%", String.valueOf(port));
        gameServerStack.getScripts().addToStartupScript("""
                cat > /opt/status-server.js << 'STATUS_EOF'
                %SCRIPT%
                STATUS_EOF

                cat > /etc/systemd/system/game-status.service << 'STATUS_EOF'
                [Unit]
                Description=Game status API
                After=network.target

                [Service]
                ExecStart=/bin/bash -c 'source %ENV% && GAME_ID=%GAME% exec node /opt/status-server.js'
                Restart=always

                [Install]
                WantedBy=multi-user.target
                STATUS_EOF

                systemctl daemon-reload
                systemctl enable --now game-status.service
                """
                .replace("%SCRIPT%", script)
                .replace("%ENV%", ax.dkarlsso.game_management.Scripts.ENVIRONMENT_VARIABLES_SCRIPT_PATH)
                .replace("%GAME%", gameServerStack.getGame().getGameId()));
    }
}
