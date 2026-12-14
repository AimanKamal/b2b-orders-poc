export const GET: (request: Request, context: { params: Promise<{ orderId: string }> }) => Promise<Response> = async () =>
  new Response(null, { status: 501 });
