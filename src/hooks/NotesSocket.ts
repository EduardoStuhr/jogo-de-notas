import type { ActionResponse } from '../shared/types'

type Ack = (result:ActionResponse)=>void
type Profile = {roomId?:string; profile?:unknown}
const offline = {ok:false,error:'Conexão interrompida. Tente novamente.'}

export class NotesSocket {
  private handlers = new Map<string,(data:any)=>void>()
  private pending = new Map<number,Ack>()
  private sequence = 0
  private ws?:WebSocket
  private retry?:number
  private delay=600
  private secret:string=crypto.randomUUID()
  private session?:Profile

  constructor() {
    try {
      const key='notas_room_secret_v1'
      this.secret=sessionStorage.getItem(key) || this.secret
      sessionStorage.setItem(key,this.secret)
    } catch { /* Keep the key for the lifetime of this page. */ }
  }

  on(event:string,handler:(value:any)=>void) {this.handlers.set(event,handler)}

  disconnect() {
    clearTimeout(this.retry)
    this.session=undefined
    const ws=this.ws
    this.ws=undefined
    ws?.close()
    this.failPending()
  }

  private failPending() {
    const callbacks=Array.from(this.pending.values())
    this.pending.clear()
    callbacks.forEach(cb=>cb(offline))
  }

  private send(event:string,data:Profile,ack:Ack) {
    const ws=this.ws
    if(ws?.readyState!==WebSocket.OPEN) return ack(offline)
    const seq=++this.sequence
    const timer=window.setTimeout(()=>{
      if(this.pending.delete(seq)) {ack(offline);ws.close()}
    },10000)
    this.pending.set(seq,result=>{clearTimeout(timer);ack(result)})
    ws.send(JSON.stringify([seq,event,data,this.secret]))
  }

  private connect(room:string,event:string,data:Profile,ack:Ack) {
    const ws=new WebSocket('wss://jogo-de-notas-live.eduardostuhrengineer.workers.dev/live/'+room)
    this.ws=ws
    const timeout=window.setTimeout(()=>ws.close(),12000)
    let opened=false
    ws.onopen=()=>{
      clearTimeout(timeout)
      if(this.ws!==ws) return
      opened=true
      this.send(event,data,result=>{
        if(result.ok) {
          this.session=event==='room:create'?{roomId:room,profile:data}:data
          this.delay=600
        } else if(result!==offline) this.disconnect()
        ack(result)
      })
    }
    ws.onmessage=message=>{
      if(this.ws!==ws) return
      const [name,value,result]=JSON.parse(message.data)
      if(name==='ack') {
        const callback=this.pending.get(value)
        this.pending.delete(value)
        callback?.(result)
      } else this.handlers.get(name)?.(value)
    }
    ws.onclose=()=>{
      clearTimeout(timeout)
      if(this.ws!==ws) return
      this.ws=undefined
      if(!opened) ack(offline)
      this.failPending()
      if(!this.session) return
      this.retry=window.setTimeout(()=>{
        if(this.session) this.connect(room,'room:join',this.session,res=>{
          if(!res.ok && res!==offline) this.handlers.get('expired')?.(res.error)
        })
      },this.delay)
      this.delay=Math.min(6000,this.delay*2)
    }
  }

  emit(event:string,arg?:any,callback?:Ack) {
    const ack:Ack=typeof arg==='function'?arg:callback??(()=>{})
    const data=typeof arg==='function'?{}:arg??{}
    if(event==='room:create'||event==='room:join') {
      this.disconnect()
      const room=event==='room:create'?'NOTAS'+crypto.randomUUID().slice(0,6).toUpperCase():data.roomId
      if(!/^[A-Z0-9]{3,12}$/.test(room)) return ack({ok:false,error:'Código inválido.'})
      return this.connect(room,event,data,ack)
    }
    if(event==='room:leave') {
      this.session=undefined
      return this.send(event,{},res=>{this.disconnect();ack(res)})
    }
    this.send(event,data,ack)
  }
}
