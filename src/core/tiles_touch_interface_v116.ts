/**
 * Session 116: Tiles Touch Interface
 * 88 Years of Touchscreen Evolution
 * Dendritic Fractal Clustering up to 3 hexels radius
 */

interface Hexel {
  q: number; // axial coordinate q
  r: number; // axial coordinate r
  radius: number; // 1-3 hexels
  clusterId: string;
  touchCount: number;
  lastTouch: number;
}

interface Dendrite {
  root: Hexel;
  branches: Hexel[];
  depth: number;
  fractalDimension: number;
}

export class TilesTouchInterface {
  private hexels: Map<string, Hexel> = new Map();
  private dendrites: Dendrite[] = [];
  private readonly MAX_RADIUS = 3;
  private touchHistory: number[] = [];
  
  constructor() {
    if (process.env.NODE_ENV !== 'test') {
    console.log('[Session 116] Tiles touch initialized');
    }
    if (process.env.NODE_ENV !== 'test') {
    console.log('[88 years] Touchscreen evolution condensed');
    }
  }

  // Create hexel at position
  createHexel(q: number, r: number, radius: number = 1): Hexel {
    const key = `${q},${r}`;
    const hexel: Hexel = {
      q, r,
      radius: Math.min(radius, this.MAX_RADIUS),
      clusterId: `cluster_${q}_${r}`,
      touchCount: 0,
      lastTouch: 0
    };
    this.hexels.set(key, hexel);
    return hexel;
  }

  // Dendritic fractal clustering up to 3 hexels radius
  clusterDendritically(centerQ: number, centerR: number): Dendrite {
    const root = this.createHexel(centerQ, centerR, 1);
    const branches: Hexel[] = [];
    
    // Expand up to MAX_RADIUS hexels
    for (let radius = 1; radius <= this.MAX_RADIUS; radius++) {
      const ring = this.getHexRing(centerQ, centerR, radius);
      branches.push(...ring);
    }
    
    const dendrite: Dendrite = {
      root,
      branches,
      depth: this.MAX_RADIUS,
      fractalDimension: this.calculateFractalDim(branches.length)
    };
    
    this.dendrites.push(dendrite);
    return dendrite;
  }

  // Get hex ring at distance
  private getHexRing(q: number, r: number, distance: number): Hexel[] {
    const ring: Hexel[] = [];
    
    for (let i = 0; i < 6 * distance; i++) {
      // Hex ring traversal
      const angle = (i / (6 * distance)) * 2 * Math.PI;
      const hexQ = q + Math.round(distance * Math.cos(angle));
      const hexR = r + Math.round(distance * Math.sin(angle));
      
      ring.push(this.createHexel(hexQ, hexR, distance));
    }
    
    return ring;
  }

  // Calculate fractal dimension
  private calculateFractalDim(branchCount: number): number {
    // Simplified: log(N) / log(R) where N=branches, R=radius
    return Math.log(branchCount + 1) / Math.log(this.MAX_RADIUS);
  }

  // Touch event
  touch(q: number, r: number): { cluster: Dendrite | null; touchId: number } {
    const key = `${q},${r}`;
    const hexel = this.hexels.get(key);
    
    if (hexel) {
      hexel.touchCount++;
      hexel.lastTouch = Date.now();
      this.touchHistory.push(hexel.lastTouch);
    }
    
    // Find parent dendrite
    const cluster = this.dendrites.find(d => 
      d.root.q === q && d.root.r === r ||
      d.branches.some(b => b.q === q && b.r === r)
    ) || null;
    
    return {
      cluster,
      touchId: this.touchHistory.length
    };
  }

  // 88 years of evolution
  getEvolutionSummary(): string {
    return `[Session 116] ${this.dendrites.length} dendrites, ` +
           `${this.hexels.size} hexels, ` +
           `${this.touchHistory.length} touches ` +
           `across ${this.MAX_RADIUS} hexel radius`;
  }
}

export const tiles = new TilesTouchInterface();

// Initialize sample
const cluster = tiles.clusterDendritically(0, 0);
if (process.env.NODE_ENV !== 'test') {
    console.log('[Tiles] Dendrite created:', cluster.branches.length, 'branches');
    }
if (process.env.NODE_ENV !== 'test') {
    console.log('[Tiles] Fractal dimension:', cluster.fractalDimension.toFixed(3));
    }
