// Unit test dùng DB giả (vi.mock "@/lib/db"): phải coi như đã cấu hình DB, nếu không code sẽ rẽ sang chế độ xem giao diện
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.DATA_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
process.env.DATA_ENCRYPTION_KEY_VERSION ??= "1";
process.env.DATA_HMAC_KEY ??= Buffer.alloc(32, 9).toString("base64");
