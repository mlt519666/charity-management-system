const glyphs:Record<string,string[]>={
  L:['33,13 23,43 15,76 21,80 48,73 72,67'],
  I:['25,17 53,12 74,13','49,16 41,44 36,73','20,80 42,77 65,74'],
  N:['16,81 27,48 34,15 40,18 52,42 61,62 65,74 71,43 82,11'],
  K:['35,13 26,48 15,78','76,14 56,31 34,48 47,54 60,72 78,77'],
  公:['43,16 35,30 18,45 5,53','62,15 69,29 86,44 96,47','51,44 42,60 24,78 39,81 67,73 78,70','64,56 75,67 88,86'],
  益:['30,10 36,22','70,9 59,25','17,34 43,31 69,28 84,28','42,34 32,47 17,56','56,34 65,43 82,50','21,60 22,81','24,60 49,57 77,55 79,59 74,80','40,60 39,79','59,59 57,78','9,85 35,83 64,80 94,79'],
  中:['22,29 22,50 24,63','26,30 46,27 76,24 81,26 77,49 72,59','26,59 49,55 74,51','55,8 53,29 50,52 46,81 45,96'],
  心:['17,53 13,69 5,78','30,52 34,70 48,83 65,87 78,73','45,30 54,38 57,52','73,37 84,46 92,62'],
  项:['9,25 24,22 40,21','25,26 23,51 21,64','7,68 26,61 40,53','47,18 69,15 94,13','72,17 65,32','48,37 47,60 49,72','51,36 70,33 86,31 88,35 83,60 80,68','67,47 66,60 59,78 43,92','68,74 82,82 92,92'],
  目:['23,18 19,46 19,68 21,87','26,20 49,16 77,13 81,16 77,38 74,72 71,87','23,40 48,35 74,32','22,60 43,56 72,54','24,82 46,78 73,75'],
  管:['27,8 21,21 8,32','23,20 37,17 48,16','34,24 42,32','65,6 58,20 49,29','62,18 78,15 92,12','71,22 78,29','47,32 54,39','18,42 13,55','18,44 48,42 80,39 88,42 79,54','32,54 30,72 30,94','34,55 68,51 67,62 35,67','33,75 55,73 74,71 72,86 34,90'],
  理:['9,25 23,21 37,19','20,24 19,47 17,69','7,48 20,45 33,41','5,74 21,67 36,58','48,17 45,35 48,54','48,18 70,15 89,13 84,35 81,48','47,35 63,31 84,29','49,52 67,49 83,46','68,15 66,42 61,82','45,68 66,64 86,62','37,87 59,84 75,81 96,80'],
  平:['20,21 54,17 80,14','24,31 32,45','74,25 61,43','8,55 31,52 64,48 93,46','51,20 49,53 47,80 46,94'],
  台:['48,12 38,28 23,44 49,41 75,35','65,23 74,29 86,44','26,57 26,78 29,87','28,58 51,55 75,53 77,58 72,77 70,85','30,83 53,81 73,78'],
}
export function paintTitle(canvas:HTMLCanvasElement,title:string){
  const unit=104, chars=[...title], widths=chars.map(c=>/[A-Z]/.test(c)?57:unit)
  const width=widths.reduce((sum,value)=>sum+value,48)
  canvas.width=width*2;canvas.height=256
  const g=canvas.getContext('2d')
  if(!g)return false
  g.scale(2,2)
  let seed=6143
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  let left=17
  for(const [index,letter] of chars.entries()){
    const paths=glyphs[letter]
    if(!paths)return false
    const latin=/[A-Z]/.test(letter)
    g.save()
    g.translate(left,12+[0,4,-3,1,2][index%5]!)
    g.rotate((index%5-2)*.018)
    g.scale(latin?.72:1,latin?1.08:1)
    g.transform(1,0,-.105,1,8,0)
    const ink=g.createLinearGradient(0,9,65,99)
    ink.addColorStop(0,'#fffef4');ink.addColorStop(.52,'#f5f6ff');ink.addColorStop(1,'#b1e0ff')
    for(const path of paths){
      const points=path.split(' ').map(pair=>pair.split(',').map(Number) as [number,number])
      const leftEdge:[number,number][]=[],rightEdge:[number,number][]=[]
      const strength=(latin?6.9:5.5)+random()*3.1
      for(let i=0;i<points.length-1;i++){
        const [x,y]=points[i]!,[ex,ey]=points[i+1]!
        const length=Math.hypot(ex-x,ey-y),count=Math.max(3,Math.ceil(length/3))
        for(let j=0;j<count;j++){
          const q=j/count,t=(i+q)/(points.length-1),cx=x+(ex-x)*q,cy=y+(ey-y)*q
          const pressure=strength*(.18+.82*Math.pow(Math.sin(Math.PI*Math.pow(t,.7)),.65))*(.78+random()*.35)
          const nx=(y-ey)/length,ny=(ex-x)/length
          leftEdge.push([cx+nx*pressure,cy+ny*pressure]);rightEdge.push([cx-nx*pressure*.77,cy-ny*pressure*.77])
          if(random()<.21){g.fillStyle='rgba(229,246,255,.34)';g.fillRect(cx+nx*(pressure+2+random()*5),cy+ny*(pressure+2),1+random()*1.7,1)}
        }
      }
      g.fillStyle=ink;g.beginPath()
      leftEdge.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))
      g.lineTo(...points.at(-1)!)
      rightEdge.reverse().forEach(([x,y])=>g.lineTo(x,y))
      g.closePath();g.fill()
    }
    g.restore()
    left+=widths[index]!
  }
  const streak=g.createLinearGradient(width*.09,0,width*.9,0)
  streak.addColorStop(0,'#def8ff00');streak.addColorStop(.28,'#d2f0ff62');streak.addColorStop(.96,'#def8ff00')
  g.fillStyle=streak
  g.beginPath();g.moveTo(width*.1,119);g.quadraticCurveTo(width*.36,96,width*.91,104)
  g.quadraticCurveTo(width*.42,100,width*.1,119);g.fill()
  return true
}
