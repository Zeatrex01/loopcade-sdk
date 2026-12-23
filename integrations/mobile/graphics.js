// Stable save IDs. Keep localized UI order independent of legacy numeric saves.
export const mobileGraphics = Object.freeze({
 ids:Object.freeze(['auto','eco','balanced','high']),
 normalize(id){return this.ids.includes(id)?id:'auto'},
 next(id){return this.ids[(this.ids.indexOf(this.normalize(id))+1)%4]},
 label(id,lang='tr'){
  const labels=lang==='tr'?['Otomatik','Pil tasarrufu','Dengeli','Yüksek']:['Auto','Battery saver','Balanced','High']
  return labels[this.ids.indexOf(this.normalize(id))]
 },
 choose(id,values){return values[this.normalize(id)]}
})
