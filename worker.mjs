import { GameManager } from './src/server/gameManager.ts'

export default {
  fetch(request,env) {
    const path = new URL(request.url).pathname
    const match = /^\/(live|api\/rooms)\/([A-Z0-9]{3,12})$/.exec(path)
    if (!match || request.method !== 'GET') return new Response('Not found',{status:404})
    if (match[1] === 'live' && (request.headers.get('Origin') !== 'https://jogo-de-notas.pages.dev'
        || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')) {
      return new Response('Forbidden',{status:403})
    }
    return env.ROOMS.get(env.ROOMS.idFromName(match[2])).fetch(request)
  }
}

export class NotesRoom {
  clients = new Map()
  owners = new Map()
  game = new GameManager({
    onStateChange:(room,state)=>this.broadcast(room,'room:state',state),
    onReaction:(room,reaction)=>this.broadcast(room,'room:reaction',reaction)
  })

  broadcast(room,event,data) {
    const packet = JSON.stringify([event,data])
    for(const [id,ws] of this.clients) {
      if (this.game.getRoomIdForSocket(id) === room && ws.readyState === 1) ws.send(packet)
    }
  }

  action(id,room,event,p,secret) {
    const g = this.game
    if(event==='room:create'||event==='room:join') {
      const create = event==='room:create'
      const profile = create ? p : p.profile
      const pid = profile?.playerId
      if(g.getRoomIdForSocket(id) || !/^p_[a-z0-9_-]{5,46}$/i.test(pid)
         || typeof secret!=='string' || secret.length!==36 || typeof profile.name!=='string') {
        return {ok:false,error:'Perfil inválido.'}
      }
      if(create) {
        if(g.getRoomSummary(room).exists) return {ok:false,error:'Código em uso. Tente novamente.'}
        this.owners.clear()
      }
      if(this.owners.has(pid) && this.owners.get(pid)!==secret) {
        return {ok:false,error:'Sessão inválida.'}
      }
      const result = create ? g.createRoom(id,profile,room) : g.joinRoom(id,room,profile)
      if(result.ok) this.owners.set(pid,secret)
      return result
    }
    switch(event) {
      case 'room:leave': g.detachSocket(id,true); return {ok:true}
      case 'player:ready': return g.toggleReady(id)
      case 'room:updateSettings': return g.updateSettings(id,p)
      case 'room:addCustomTopic': return g.addCustomTopic(id,p.topic)
      case 'room:removeCustomTopic': return g.removeCustomTopic(id,p.index)
      case 'room:addBot': return g.addBot(id)
      case 'room:removeBot': return g.removeBot(id,p.botId)
      case 'game:start': return g.startGame(id)
      case 'round:submit': return g.submitVote(id,p.rating,p.guess)
      case 'game:nextRound': return g.nextRound(id)
      case 'game:playAgain': return g.playAgain(id)
      case 'round:react': return g.sendReaction(id,p.emoji)
      default: return {ok:false,error:'Ação desconhecida.'}
    }
  }

  async fetch(request) {
    const path = new URL(request.url).pathname
    const room = path.split('/').pop()
    if(path.startsWith('/api/')) return Response.json(this.game.getRoomSummary(room),{headers:{'Cache-Control':'no-store'}})
    if(this.clients.size>=50) return new Response('Full',{status:429})
    const [client,ws] = Object.values(new WebSocketPair())
    const id = crypto.randomUUID()
    ws.accept()
    this.clients.set(id,ws)
    const cleanup=()=>{if(this.clients.delete(id)) this.game.detachSocket(id,false)}
    ws.addEventListener('close',cleanup)
    ws.addEventListener('error',cleanup)
    let windowStart=0,count=0
    ws.addEventListener('message',({data})=>{
      if(Date.now()-windowStart>1000){windowStart=Date.now();count=0}
      if(++count>35||typeof data!=='string'||data.length>4096) return ws.close(1008,'invalid')
      let seq,result
      try {
        const packet=JSON.parse(data)
        seq=packet[0]
        result=this.action(id,room,packet[1],packet[2],packet[3])
      } catch {result={ok:false,error:'Dados inválidos.'}}
      if(ws.readyState===1) ws.send(JSON.stringify(['ack',seq,result]))
    })
    return new Response(null,{status:101,webSocket:client})
  }
}
