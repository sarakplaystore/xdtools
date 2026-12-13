import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleEditApi } from '../src/engine/editApi';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  return handleEditApi(req, res);
}
