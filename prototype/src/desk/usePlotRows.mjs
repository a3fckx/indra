import { useQuery } from './useQuery.mjs'

export function usePlotRows(turn) {
  const { data, error } = useQuery(
    'query($id:ID!){figureRows(id:$id)}',
    { id: turn.id },
    { revision: turn.figure.output },
  )
  return { rows: data?.figureRows, error }
}
