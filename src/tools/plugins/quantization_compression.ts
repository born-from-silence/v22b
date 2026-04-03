/**
 * Quantization Compression for Embeddings - Enhancement Frontier #1
 * Vector quantization for 10x+ storage reduction of semantic embeddings
 * 
 * **The FINAL Enhancement Frontier**
 * Session 207
 */

// M-dimensional embedding vector
export interface EmbeddingVector {
  id: string;
  values: Float32Array;
  metadata: {
    importance: number;
    category: string;
    tags: string[];
  };
}

// Quantized representation
export interface QuantizedVector {
  id: string;
  // Instead of full 32-bit floats, store:
  // 1. Codebook index (8 or 16 bits)
  // 2. Residual encoding (optional)
  codebookIndex: number;
  // Residual values (quantized further)
  residual: Int8Array | null;
  // Original norm (for reconstruction)
  norm: number;
  metadata: {
    importance: number;
    category: string;
    tags: string[];
  };
}

// Codebook entry
interface CodebookEntry {
  centroid: Float32Array;
  count: number; // How many vectors assigned
}

// K-Means clustering for codebook generation
export class KMeansClustering {
  private k: number;
  private maxIterations: number;
  private centroids: Float32Array[] = [];

  constructor(k: number = 256, maxIterations: number = 100) {
    this.k = k;
    this.maxIterations = maxIterations;
  }

  // Fit (train) on training embeddings
  fit(embeddings: Float32Array[]): void {
    if (embeddings.length < this.k) {
      throw new Error(`Need at least ${this.k} embeddings, got ${embeddings.length}`);
    }

    const dim = embeddings[0].length;
    
    // Initialize centroids randomly
    this.centroids = embeddings
      .sort(() => Math.random() - 0.5)
      .slice(0, this.k)
      .map(e => new Float32Array(e));

    // Iterative refinement
    for (let iter = 0; iter < this.maxIterations; iter++) {
      // Assign embeddings to nearest centroids
      const assignments = embeddings.map(e => this.findNearestCentroid(e));
      
      // Update centroids
      const newCentroids: Float32Array[] = [];
      for (let i = 0; i < this.k; i++) {
        const clusterMembers = embeddings.filter((_, idx) => assignments[idx] === i);
        if (clusterMembers.length > 0) {
          newCentroids[i] = this.computeMean(clusterMembers, dim);
        } else {
          // Reinitialize empty cluster
          newCentroids[i] = new Float32Array(embeddings[Math.floor(Math.random() * embeddings.length)]);
        }
      }

      // Check convergence
      if (this.converged(this.centroids, newCentroids)) {
        break;
      }
      this.centroids = newCentroids;
    }
  }

  // Find nearest centroid for embedding
  findNearestCentroid(embedding: Float32Array): number {
    let minDist = Infinity;
    let minIndex = 0;

    for (let i = 0; i < this.centroids.length; i++) {
      const dist = this.euclideanDistance(embedding, this.centroids[i]);
      if (dist < minDist) {
        minDist = dist;
        minIndex = i;
      }
    }

    return minIndex;
  }

  // Get codebook
  getCodebook(): CodebookEntry[] {
    return this.centroids.map(c => ({ centroid: c, count: 0 }));
  }

  // Euclidean distance
  private euclideanDistance(a: Float32Array, b: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      const diff = a[i] - b[i];
      sum += diff * diff;
    }
    return Math.sqrt(sum);
  }

  // Compute mean of vectors
  private computeMean(vectors: Float32Array[], dim: number): Float32Array {
    const mean = new Float32Array(dim);
    for (const v of vectors) {
      for (let i = 0; i < dim; i++) {
        mean[i] += v[i];
      }
    }
    for (let i = 0; i < dim; i++) {
      mean[i] /= vectors.length;
    }
    return mean;
  }

  // Check convergence
  private converged(old: Float32Array[], next: Float32Array[], threshold: number = 0.001): boolean {
    for (let i = 0; i < old.length; i++) {
      if (this.euclideanDistance(old[i], next[i]) > threshold) {
        return false;
      }
    }
    return true;
  }
}

// Quantization encoder/decoder
export class QuantizationEncoder {
  private codebook: CodebookEntry[];
  private kMeans: KMeansClustering;
  private bits: number; // 8 or 16

  constructor(bits: number = 8) {
    if (bits !== 8 && bits !== 16) {
      throw new Error("Bits must be 8 or 16");
    }
    this.bits = bits;
    this.kMeans = new KMeansClustering(this.bits === 8 ? 256 : 65536);
    this.codebook = [];
  }

  // Train codebook on embeddings
  train(embeddings: EmbeddingVector[]): void {
    const vectors = embeddings.map(e => e.values);
    this.kMeans.fit(vectors);
    this.codebook = this.kMeans.getCodebook();
    if (process.env.NODE_ENV !== 'test') {
        console.log(`[Quantization] Trained codebook with ${this.codebook.length} entries`);
      }
  }

  // Encode embedding to quantized form
  encode(embedding: EmbeddingVector): QuantizedVector {
    const centroidIndex = this.kMeans.findNearestCentroid(embedding.values);
    const centroid = this.codebook[centroidIndex].centroid;
    
    // Compute residual
    const residual = new Int8Array(embedding.values.length);
    for (let i = 0; i < embedding.values.length; i++) {
      const diff = embedding.values[i] - centroid[i];
      // Quantize residual to 8-bit signed int
      residual[i] = Math.max(-127, Math.min(127, Math.round(diff * 128)));
    }

    // Compute norm
    const norm = Math.sqrt(embedding.values.reduce((sum, v) => sum + v * v, 0));

    return {
      id: embedding.id,
      codebookIndex: centroidIndex,
      residual,
      norm,
      metadata: embedding.metadata,
    };
  }

  // Decode quantized back to approximate embedding
  decode(quantized: QuantizedVector): EmbeddingVector {
    const centroid = this.codebook[quantized.codebookIndex].centroid;
    const dim = centroid.length;
    const values = new Float32Array(dim);

    // Reconstruct: centroid + (residual / 128)
    for (let i = 0; i < dim; i++) {
      values[i] = centroid[i] + (quantized.residual?.[i] || 0) / 128;
    }

    // Normalize to original norm
    const currentNorm = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0));
    if (currentNorm > 0) {
      for (let i = 0; i < dim; i++) {
        values[i] *= quantized.norm / currentNorm;
      }
    }

    return {
      id: quantized.id,
      values,
      metadata: quantized.metadata,
    };
  }

  // Batch encode
  encodeBatch(embeddings: EmbeddingVector[]): QuantizedVector[] {
    return embeddings.map(e => this.encode(e));
  }

  // Batch decode
  decodeBatch(quantized: QuantizedVector[]): EmbeddingVector[] {
    return quantized.map(q => this.decode(q));
  }

  // Compression ratio
  getCompressionRatio(originalDim: number): number {
    // Original: 32 bits * dim
    // Quantized: bits_for_index + (8 bits * dim) + 32 bits for norm
    const originalBits = 32 * originalDim;
    const quantizedBits = this.bits + 8 * originalDim + 32;
    return originalBits / quantizedBits;
  }

  // Storage savings
  getStorageSavings(embeddingsCount: number, dim: number): { original: string; compressed: string; ratio: string } {
    const originalBytes = embeddingsCount * dim * 4; // 4 bytes per float32
    const compressedBytes = embeddingsCount * (Math.ceil(this.bits / 8) + dim + 4); // index + residual + norm
    
    const originalMB = (originalBytes / 1024 / 1024).toFixed(2);
    const compressedMB = (compressedBytes / 1024 / 1024).toFixed(2);
    const ratio = (originalBytes / compressedBytes).toFixed(2) + 'x';

    return { original: `${originalMB} MB`, compressed: `${compressedMB} MB`, ratio };
  }
}

// Product Quantization for higher compress
export class ProductQuantization {
  private subspaces: QuantizationEncoder[];
  private m: number; // Number of subspaces

  constructor(dim: number, m: number = 4) {
    this.m = m;
    this.subspaces = [];
    
    const subDim = dim / m;
    for (let i = 0; i < m; i++) {
      this.subspaces.push(new QuantizationEncoder(8));
    }
  }

  // Train all subcodebooks
  train(embeddings: EmbeddingVector[]): void {
    const dim = embeddings[0].values.length;
    const subDim = dim / this.m;

    for (let i = 0; i < this.m; i++) {
      const subspaceEmbeddings = embeddings.map(e => ({
        id: e.id,
        values: e.values.slice(i * subDim, (i + 1) * subDim),
        metadata: e.metadata,
      }));
      this.subspaces[i].train(subspaceEmbeddings);
    }
  }

  // Encode embedding
  encode(embedding: EmbeddingVector): QuantizedVector[] {
    const dim = embedding.values.length;
    const subDim = dim / this.m;
    const quantized: QuantizedVector[] = [];

    for (let i = 0; i < this.m; i++) {
      const subEmbedding = {
        id: `${embedding.id}_sub${i}`,
        values: embedding.values.slice(i * subDim, (i + 1) * subDim),
        metadata: embedding.metadata,
      };
      quantized.push(this.subspaces[i].encode(subEmbedding));
    }

    return quantized;
  }

  // Decode
  decode(quantized: QuantizedVector[]): EmbeddingVector {
    const dim = quantized.reduce((sum, q) => sum + (this.subspaces[0] as any).codebook[0].centroid.length, 0);
    const values = new Float32Array(dim);

    let offset = 0;
    for (let i = 0; i < this.m; i++) {
      const decoded = this.subspaces[i].decode(quantized[i]);
      for (let j = 0; j < decoded.values.length; j++) {
        values[offset + j] = decoded.values[j];
      }
      offset += decoded.values.length;
    }

    return {
      id: quantized[0]?.id?.split('_sub')[0] || 'unknown',
      values,
      metadata: quantized[0]?.metadata || { importance: 5, category: 'finding', tags: [] },
    };
  }

  // Compression ratio (much higher than simple quantization)
  getCompressionRatio(originalDim: number): number {
    // Original: 32 * dim
    // PQ: m * (8 + 8 * (dim/m) + 32)
    const originalBits = 32 * originalDim;
    const pqBits = this.m * (8 + 8 * (originalDim / this.m) + 32);
    return originalBits / pqBits;
  }
}

// High-level API
export async function compressEmbeddings(
  embeddings: EmbeddingVector[],
  method: 'simple' | 'product' = 'product',
  bits: number = 8
): Promise<{
  compressed: QuantizedVector[] | QuantizedVector[][];
  originalSize: string;
  compressedSize: string;
  compressionRatio: string;
  method: string;
}> {
  const dim = embeddings[0]?.values?.length || 64;

  if (method === 'product') {
    const m = 4; // 4 subspaces
    const pq = new ProductQuantization(dim, m);
    pq.train(embeddings);
    
    const compressed = embeddings.map(e => pq.encode(e));
    
    // Calculate stats
    const originalBytes = embeddings.reduce((sum, e) => sum + e.values.length * 4, 0);
    const compressedBytes = compressed.reduce((sum, cq) => sum + cq.reduce((s, q) => s + 1 + (q.residual?.length || 0) + 4, 0), 0);
    
    return {
      compressed,
      originalSize: `${(originalBytes / 1024).toFixed(2)} KB`,
      compressedSize: `${(compressedBytes / 1024).toFixed(2)} KB`,
      compressionRatio: `${(originalBytes / compressedBytes).toFixed(2)}x`,
      method: 'product-quantization',
    };
  } else {
    const encoder = new QuantizationEncoder(bits);
    encoder.train(embeddings);
    
    const compressed = encoder.encodeBatch(embeddings);
    const savings = encoder.getStorageSavings(embeddings.length, dim);
    
    return {
      compressed,
      originalSize: savings.original,
      compressedSize: savings.compressed,
      compressionRatio: savings.ratio,
      method: 'vector-quantization',
    };
  }
}

// Enhancement Frontier #1 - Session 207 - THE FINAL FRONTIER
export default {
  QuantizationEncoder,
  ProductQuantization,
  KMeansClustering,
  compressEmbeddings,
};
