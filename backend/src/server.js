import "dotenv/config";
import cors from "cors";
import express from "express";
import routes from "./routes.js";
import { InputError } from "./routes.js";

const app = express();
const port = Number(process.env.PORT ?? 3001);
const allowedOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";

app.use(cors({ origin: allowedOrigin }));
app.use(express.json({ limit: "30kb" }));

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.use("/api", routes);

app.use((error, _request, response, _next) => {
  const status = error instanceof InputError ? error.status : 500;
  if (status === 500) console.error(error.message);
  response.status(status).json({
    error: status === 500 ? "The server could not complete the request." : error.message,
  });
});

app.listen(port, () => {
  console.log(`Expense Splitter API listening on port ${port}`);
});
