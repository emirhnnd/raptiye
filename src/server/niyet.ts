import { handleIntent, handleStatus } from '../core/server.ts';

export const maxDuration = 30;

export const GET = () => handleStatus(process.env.GEMINI_API_KEY);
export const POST = (req: Request) => handleIntent(req, process.env.GEMINI_API_KEY);
