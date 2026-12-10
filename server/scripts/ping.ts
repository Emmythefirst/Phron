import { cgGet } from "../src/data/client.ts";
console.log("ping via resilient client ->", JSON.stringify(await cgGet("/ping")));
