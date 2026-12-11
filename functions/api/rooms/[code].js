export function onRequestGet({params}) {
  if(!/^[A-Z0-9]{3,12}$/.test(params.code)) return Response.json({exists:false})
  return fetch('https://jogo-de-notas-live.eduardostuhrengineer.workers.dev/api/rooms/'+params.code)
}
