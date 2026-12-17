import { json } from "../http/response.js";

export const handler = async () => json(200, { status: "ok", service: "tartean-api" });
