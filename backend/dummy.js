const API_SECRET = "sk-live-hardcoded-secret-123";

export async function login(req: any, db: any) {
  const query = "SELECT * FROM users WHERE email = '" + req.body.email + "'";
  const user = await db.query(query);
  if (!user) return null;
  return { token: API_SECRET, user };
}
