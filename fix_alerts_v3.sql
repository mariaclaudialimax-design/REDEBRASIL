
DROP TABLE IF EXISTS analytics_alerts;
CREATE TABLE analytics_alerts (
    id TEXT PRIMARY KEY,
    alert_day TEXT,
    severity TEXT,
    title TEXT,
    description TEXT,
    status TEXT DEFAULT 'open',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME
);
INSERT INTO analytics_alerts (id, alert_day, severity, title, description)
VALUES ('init-test-v3', date('now'), 'low', 'Monitoramento D1 Ativo', 'Tabela restaurada com coluna title');
