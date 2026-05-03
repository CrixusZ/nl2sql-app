"""
生成电商示例库 `ecommerce.db`（约 2000+ 行业务行）。
运行（在 backend 目录）：  python -m app.db.seed_ecommerce
"""

from __future__ import annotations

import os
import random
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_DB = BACKEND_ROOT / "data" / "ecommerce.db"

CITIES = ["上海", "北京", "深圳", "广州", "杭州", "成都", "武汉", "西安", "南京", "苏州"]
STATUSES = ["paid", "shipped", "completed", "cancelled"]
PRODUCT_PREFIX = ["智能", "便携", "家用", "专业", "经典", "轻量"]
PRODUCT_SUBJ = ["耳机", "背包", "水杯", "键盘", "台灯", "支架", "充电宝", "鼠标", "护肤套装", "行李箱"]
COMMENTS = ["很好", "性价比高", "物流快", "一般", "推荐", "符合预期", "包装不错"]


def _dt(rng: random.Random, start: datetime, days: int) -> str:
    d = start + timedelta(days=rng.randint(0, days), hours=rng.randint(0, 23))
    return d.strftime("%Y-%m-%d %H:%M:%S")


def seed(db_path: Path | None = None) -> Path:
    path = Path(db_path or os.environ.get("BUSINESS_DATABASE_PATH") or DEFAULT_DB)
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        path.unlink()

    rng = random.Random(42)
    conn = sqlite3.connect(path)
    cur = conn.cursor()

    cur.executescript(
        """
        PRAGMA foreign_keys = ON;
        CREATE TABLE categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            parent_id INTEGER REFERENCES categories(id)
        );
        CREATE TABLE users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            city TEXT NOT NULL,
            register_date TEXT NOT NULL
        );
        CREATE TABLE products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category_id INTEGER NOT NULL REFERENCES categories(id),
            price REAL NOT NULL,
            stock INTEGER NOT NULL,
            created_date TEXT NOT NULL
        );
        CREATE TABLE orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id),
            total_amount REAL NOT NULL,
            status TEXT NOT NULL,
            order_date TEXT NOT NULL
        );
        CREATE TABLE order_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES orders(id),
            product_id INTEGER NOT NULL REFERENCES products(id),
            quantity INTEGER NOT NULL,
            unit_price REAL NOT NULL
        );
        CREATE TABLE reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id),
            product_id INTEGER NOT NULL REFERENCES products(id),
            rating INTEGER NOT NULL,
            comment TEXT,
            review_date TEXT NOT NULL
        );
        """
    )

    # 32 个分类：8 个一级 + 每类 3 个子类
    top_names = ["数码", "服饰", "家居", "食品", "美妆", "运动", "图书", "母婴"]
    cat_rows = [(t, None) for t in top_names]
    cur.executemany("INSERT INTO categories (name, parent_id) VALUES (?, ?)", cat_rows)
    cur.execute("SELECT id, name FROM categories WHERE parent_id IS NULL ORDER BY id")
    tops = cur.fetchall()
    inserts = []
    for tid, tname in tops:
        for k in range(1, 4):
            inserts.append((f"{tname}-子类{k}", tid))
    cur.executemany("INSERT INTO categories (name, parent_id) VALUES (?, ?)", inserts)

    cur.execute("SELECT id FROM categories WHERE parent_id IS NOT NULL")
    leaf_cat_ids = [r[0] for r in cur.fetchall()]

    start = datetime(2024, 1, 1)
    n_users = 800
    users_data = []
    for i in range(1, n_users + 1):
        users_data.append(
            (
                f"用户{i}",
                f"user{i}@demo.nl2sql.local",
                rng.choice(CITIES),
                _dt(rng, start, 400),
            )
        )
    cur.executemany(
        "INSERT INTO users (name, email, city, register_date) VALUES (?,?,?,?)",
        users_data,
    )

    n_products = 520
    products_data = []
    for i in range(1, n_products + 1):
        pname = f"{rng.choice(PRODUCT_PREFIX)}{rng.choice(PRODUCT_SUBJ)}-{i:03d}"
        products_data.append(
            (
                pname,
                rng.choice(leaf_cat_ids),
                round(rng.uniform(9.9, 1299.0), 2),
                rng.randint(0, 500),
                _dt(rng, start, 380),
            )
        )
    cur.executemany(
        "INSERT INTO products (name, category_id, price, stock, created_date) VALUES (?,?,?,?,?)",
        products_data,
    )

    n_orders = 1400
    orders_data = []
    for i in range(1, n_orders + 1):
        orders_data.append(
            (
                rng.randint(1, n_users),
                0.0,  # total filled later — SQLite 无计算字段，先占位后更新或插入时算
                rng.choice(STATUSES),
                _dt(rng, start, 365),
            )
        )

    # 先插入订单，金额在插入 order_items 后更新
    cur.executemany(
        "INSERT INTO orders (user_id, total_amount, status, order_date) VALUES (?,?,?,?)",
        orders_data,
    )

    order_items_rows: list[tuple[int, int, int, float]] = []
    for oid in range(1, n_orders + 1):
        n_lines = rng.randint(1, 4)
        for _ in range(n_lines):
            pid = rng.randint(1, n_products)
            cur.execute("SELECT price FROM products WHERE id = ?", (pid,))
            unit = float(cur.fetchone()[0])
            qty = rng.randint(1, 3)
            order_items_rows.append((oid, pid, qty, unit))

    cur.executemany(
        "INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (?,?,?,?)",
        order_items_rows,
    )

    cur.execute(
        """
        UPDATE orders SET total_amount = (
            SELECT IFNULL(SUM(quantity * unit_price), 0) FROM order_items WHERE order_items.order_id = orders.id
        )
        """
    )

    n_reviews = 900
    reviews_data = []
    for _ in range(n_reviews):
        reviews_data.append(
            (
                rng.randint(1, n_users),
                rng.randint(1, n_products),
                rng.randint(3, 5),
                rng.choice(COMMENTS) * rng.randint(1, 2),
                _dt(rng, start, 300),
            )
        )
    cur.executemany(
        "INSERT INTO reviews (user_id, product_id, rating, comment, review_date) VALUES (?,?,?,?,?)",
        reviews_data,
    )

    conn.commit()
    cur.execute("SELECT COUNT(*) FROM order_items")
    item_count = cur.fetchone()[0]
    cur.execute(
        """
        SELECT
            (SELECT COUNT(*) FROM categories)
            + (SELECT COUNT(*) FROM users)
            + (SELECT COUNT(*) FROM products)
            + (SELECT COUNT(*) FROM orders)
            + (SELECT COUNT(*) FROM order_items)
            + (SELECT COUNT(*) FROM reviews)
        """
    )
    total_rows = cur.fetchone()[0]
    conn.close()
    print(f"写入 {path} ，order_items={item_count} ，六表合计行数 ≈ {total_rows}")
    return path


if __name__ == "__main__":
    seed()
