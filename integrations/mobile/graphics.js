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

// Two player choices. The renderer remains free to use the legacy internal tiers.
export const casualGraphics = Object.freeze({
 ids:Object.freeze(['auto','eco']),
 normalize(id){return id==='eco'?'eco':'auto'},
 next(id){return this.normalize(id)==='eco'?'auto':'eco'},
 label(id,lang='en'){
  const tr=/^tr(?:-|$)/i.test(lang)
  return this.normalize(id)==='eco'?(tr?'Pil tasarrufu':'Battery saver'):(tr?'Standart':'Standard')
 },
 choose(id,values){return values[this.normalize(id)]}
})
