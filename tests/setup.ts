process.env.DATA_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
process.env.DATA_ENCRYPTION_KEY_VERSION ??= "1";
process.env.DATA_HMAC_KEY ??= Buffer.alloc(32, 9).toString("base64");
