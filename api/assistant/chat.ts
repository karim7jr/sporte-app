import { generateAssistantChatPayload } from '../_lib/backendCore';
import { jsonResponse, readJsonBody } from '../_lib/http';

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (parsed.ok === false) {
    return parsed.response;
  }
  const result = await generateAssistantChatPayload(parsed.data);
  return jsonResponse(result.body, result.status);
}
