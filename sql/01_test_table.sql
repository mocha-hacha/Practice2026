-- Учебная таблица для знакомства с SQL.
-- Данные не связаны с предметной областью проекта.

CREATE TABLE test (
    id INTEGER PRIMARY KEY,
    name VARCHAR(50),
    age INTEGER,
    city VARCHAR(50)
);

INSERT INTO test (id, name, age, city) VALUES
    (1, 'Алексей', 21, 'Москва'),
    (2, 'Мария', 24, 'Казань'),
    (3, 'Иван', 19, 'Минск'),
    (4, 'Ольга', 27, 'Самара'),
    (5, 'Дмитрий', 22, 'Томск');

-- Проверка содержимого таблицы:
SELECT * FROM test ORDER BY id;
