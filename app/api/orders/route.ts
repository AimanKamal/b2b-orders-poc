export const GET: (request: Request) => Promise<Response> = async () =>
  new Response(null, { status: 501 });

export const POST: (request: Request) => Promise<Response> = async () =>
  new Response(null, { status: 501 });
