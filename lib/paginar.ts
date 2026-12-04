/** Supabase devuelve máximo 1000 filas por consulta: esto pide de a 1000 hasta traerlas todas. */
export async function traerTodo<T>(
  pedir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  tam = 1000,
): Promise<T[]> {
  const todo: T[] = [];
  for (let desde = 0; ; desde += tam) {
    const { data, error } = await pedir(desde, desde + tam - 1);
    if (error || !data) break;
    todo.push(...data);
    if (data.length < tam) break;
  }
  return todo;
}
