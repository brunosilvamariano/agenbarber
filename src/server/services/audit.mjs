import { database } from "../database/connection.mjs";
export async function audit(userId, action) {
  await database()
    .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
    .run(userId, action);
}
