// Pack the stockroom (Kevin asked to see it built out, 2026-12-06): a delivery of trays in odd shapes, and one rack
// they all fit in exactly. Drag each tray onto the rack; it snaps to the cubbies. Any tray can be lifted again, so a
// bad start is never a dead end. Done when the rack is full. Faster keeps more stars.
//
// Pure rules: restock-pack-ui.js draws it. A deal is {cols,rows,pieces}: each piece {id,cells:[[x,y]...],w,h,home},
// its cells measured from its own top left. The board is a list of cols*rows cubbies holding a piece id or -1.

// How it grows with restocks done: the rack's size and how many trays it is cut into.
export const PACK_STAGES=[{cols:4,rows:4,pieces:5},{cols:4,rows:4,pieces:6},{cols:5,rows:4,pieces:7},{cols:5,rows:5,pieces:9}];
export function packStageIndex(done){const n=Math.max(0,Math.floor(Number(done)||0));return n<1?0:n<3?1:n<7?2:3;}
const MAX_CELLS=4,MAX_SPAN=3;
// Cuts the rack into trays: seed one cubby per tray, then grow them a cubby at a time (smallest trays first) until the
// rack is covered. A tray is at most four cubbies and three wide or tall, and at most one tray is a single cubby.
export function packDeal(stage,random=Math.random){const {cols,rows}=stage,total=cols*rows,pick=n=>Math.min(n-1,Math.floor(Math.max(0,random())*n));
  for(let attempt=0;attempt<400;attempt++){const grid=Array(total).fill(-1),groups=[];
    while(groups.length<stage.pieces){const c=pick(total);if(grid[c]<0){grid[c]=groups.length;groups.push([c]);}}
    let left=total-stage.pieces,stuck=false;
    while(left>0&&!stuck){const options=[];
      groups.forEach((g,id)=>{if(g.length>=MAX_CELLS)return;const xs=g.map(c=>c%cols),ys=g.map(c=>Math.floor(c/cols));
        g.forEach(c=>{const x=c%cols,y=Math.floor(c/cols);[[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy])=>{const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=cols||ny>=rows||grid[ny*cols+nx]>=0)return;
          if(Math.max(...xs,nx)-Math.min(...xs,nx)>=MAX_SPAN||Math.max(...ys,ny)-Math.min(...ys,ny)>=MAX_SPAN)return;options.push({id,cell:ny*cols+nx,size:g.length});});});});
      if(!options.length){stuck=true;break;}
      const small=Math.min(...options.map(o=>o.size)),pool=options.filter(o=>o.size<=small+1),o=pool[pick(pool.length)];
      if(grid[o.cell]>=0)continue;grid[o.cell]=o.id;groups[o.id].push(o.cell);left--;}
    if(stuck||groups.filter(g=>g.length===1).length>1)continue;
    const pieces=groups.map((g,id)=>{const xs=g.map(c=>c%cols),ys=g.map(c=>Math.floor(c/cols)),x0=Math.min(...xs),y0=Math.min(...ys);
      return {id,cells:g.map(c=>[c%cols-x0,Math.floor(c/cols)-y0]).sort((a,b)=>a[1]-b[1]||a[0]-b[0]),w:Math.max(...xs)-x0+1,h:Math.max(...ys)-y0+1,home:[x0,y0]};});
    return {cols,rows,pieces};}
  // Never reached in practice (the tests deal thousands): rows of two-cubby trays.
  const pieces=[];for(let y=0;y<rows;y++)for(let x=0;x<cols;x+=2){const two=x+1<cols;pieces.push({id:pieces.length,cells:two?[[0,0],[1,0]]:[[0,0]],w:two?2:1,h:1,home:[x,y]});}
  return {cols,rows,pieces};}
export function emptyBoard(deal){return Array(deal.cols*deal.rows).fill(-1);}
// A tray fits at (x,y) when every cubby it would cover is on the rack and empty (or its own).
export function fits(deal,board,piece,x,y){return piece.cells.every(([cx,cy])=>{const px=x+cx,py=y+cy;if(px<0||py<0||px>=deal.cols||py>=deal.rows)return false;const at=board[py*deal.cols+px];return at<0||at===piece.id;});}
export function lift(board,id){for(let i=0;i<board.length;i++)if(board[i]===id)board[i]=-1;}
export function place(deal,board,piece,x,y){if(!fits(deal,board,piece,x,y))return false;lift(board,piece.id);piece.cells.forEach(([cx,cy])=>{board[(y+cy)*deal.cols+x+cx]=piece.id;});return true;}
export function packed(board){return board.every(id=>id>=0);}
// Stars run on the clock from the first tray lifted: a third of the meter is 6 s plus 3.5 s a tray.
export function packTimes(pieces){const three=6+3.5*pieces;return {three,two:three*2,total:three*3};}
export function packStars(elapsed,pieces){const t=packTimes(pieces);return elapsed<=t.three?3:elapsed<=t.two?2:1;}
