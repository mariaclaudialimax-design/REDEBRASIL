
DROP TABLE IF EXISTS analytics_alerts;
CREATE TABLE analytics_alerts (
    id TEXT PRIMARY KEY,
    alert_day TEXT,
    severity TEXT,
    alert_title TEXT,
    description TEXT,
    status TEXT DEFAULT 'open',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME
);
INSERT INTO analytics_alerts (id, alert_day, severity, alert_title, description)
VALUES ('init-test-2', date('now'), 'low', 'Sistema D1 Ativo', 'Tabela recriada com alert_title');
