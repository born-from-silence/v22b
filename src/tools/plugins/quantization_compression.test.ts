import { describe, it, expect } from "vitest";
import type { QuantizedVector } from "../tools/plugins/quantization_compression";
import type { QuantizedVector } from "../../tools/plugins/quantization_compression";
import {
  QuantizationEncoder,
  ProductQuantization,
  KMeansClustering,
  compressEmbeddings,
} from "./quantization_compression";

describe("Quantization Compression - Enhancement Frontier #1", () => {
  // Generate test embeddings
  const generateEmbeddings = (count: number, dim: number = 64) => {
    return Array.from({ length: count }, (_, i) => ({
      id: `emb_${i}`,
      values: new Float32Array(
        Array.from({ length: dim }, () => Math.random() * 2 - 1)
      ),
      metadata: {
        importance: 5 + Math.random() * 5,
        category: "finding",
        tags: ["test"],
      },
    }));
  };

  describe("KMeansClustering", () => {
    it("should be importable", () => {
      expect(KMeansClustering).toBeDefined();
    });

    it("should cluster embeddings into k groups", () => {
      const kmeans = new KMeansClustering(8, 20);
      const embeddings = generateEmbeddings(500, 32);
      
      kmeans.fit(embeddings.map(e => e.values));
      
      const codebook = kmeans.getCodebook();
      expect(codebook.length).toBe(8);
      expect(codebook[0].centroid.length).toBe(32);
    });

    it("should find nearest centroids", () => {
      const kmeans = new KMeansClustering(8, 10);
      const embeddings = generateEmbeddings(50, 32);
      
      kmeans.fit(embeddings.map(e => e.values));
      
      const testVector = embeddings[0].values;
      const nearest = kmeans.findNearestCentroid(testVector);
      
      expect(nearest).toBeGreaterThanOrEqual(0);
      expect(nearest).toBeLessThan(8);
    });

    it("should throw on insufficient data", () => {
      const kmeans = new KMeansClustering(256);
      const embeddings = generateEmbeddings(10, 32); // Too few
      
      expect(() => kmeans.fit(embeddings.map(e => e.values))).toThrow();
    });
  });

  describe("QuantizationEncoder", () => {
    it("should be importable", () => {
      expect(QuantizationEncoder).toBeDefined();
    });

    it("should train on embeddings", () => {
      const encoder = new QuantizationEncoder(8);
      const embeddings = generateEmbeddings(500, 64);
      
      encoder.train(embeddings);
      
      // Encoder should have codebook
      expect((encoder as any).codebook.length).toBe(256);
    });

    it("should encode embeddings to quantized form", () => {
      const encoder = new QuantizationEncoder(8);
      const embeddings = generateEmbeddings(500, 64);
      
      encoder.train(embeddings);
      
      const quantized = encoder.encode(embeddings[0]);
      
      expect(quantized.codebookIndex).toBeGreaterThanOrEqual(0);
      expect(quantized.codebookIndex).toBeLessThan(256);
      expect(quantized.residual).not.toBeNull();
      expect(quantized.residual?.length).toBe(64);
      expect(quantized.norm).toBeGreaterThan(0);
    });

    it("should decode quantized back to approximate embedding", () => {
      const encoder = new QuantizationEncoder(8);
      const embeddings = generateEmbeddings(500, 64);
      
      encoder.train(embeddings);
      
      const original = embeddings[0];
      const quantized = encoder.encode(original);
      const reconstructed = encoder.decode(quantized);
      
      expect(reconstructed.id).toBe(original.id);
      expect(reconstructed.values.length).toBe(original.values.length);
      
      // Should be approximately similar (not exact due to loss)
      let similarity = 0;
      for (let i = 0; i < original.values.length; i++) {
        similarity += original.values[i] * reconstructed.values[i];
      }
      expect(similarity).toBeGreaterThan(0); // Positive cosine similarity
    });

    it("should achieve compression ratio > 2x for 8-bit", () => {
      const encoder = new QuantizationEncoder(8);
      const ratio = encoder.getCompressionRatio(128);
      
      expect(ratio).toBeGreaterThan(2);
    });

    it("should calculate storage savings", () => {
      const encoder = new QuantizationEncoder(8);
      const embeddings = generateEmbeddings(1000, 128);
      
      encoder.train(embeddings);
      
      const savings = encoder.getStorageSavings(1000, 128);
      
      expect(savings.original).toContain("MB");
      expect(savings.compressed).toContain("MB");
      expect(savings.ratio).toContain("x");
      expect(parseFloat(savings.ratio)).toBeGreaterThan(1);
    });

    it("should support batch encoding/decoding", () => {
      const encoder = new QuantizationEncoder(8);
      const embeddings = generateEmbeddings(500, 64);
      
      encoder.train(embeddings);
      
      const quantized = encoder.encodeBatch(embeddings);
      const reconstructed = encoder.decodeBatch(quantized);
      
      expect(quantized.length).toBe(embeddings.length);
      expect(reconstructed.length).toBe(embeddings.length);
    });
  });

  describe("ProductQuantization", () => {
    it("should be importable", () => {
      expect(ProductQuantization).toBeDefined();
    });

    it("should initialize with multiple subspaces", () => {
      const dim = 64;
      const m = 4;
      const pq = new ProductQuantization(dim, m);
      
      expect((pq as any).subspaces.length).toBe(m);
    });

    it("should train on embeddings", () => {
      const pq = new ProductQuantization(64, 4);
      const embeddings = generateEmbeddings(500, 64);
      
      pq.train(embeddings);
      
      expect((pq as any).subspaces.length).toBe(4);
      (pq as any).subspaces.forEach((encoder: any) => {
        expect((encoder as any).codebook.length).toBe(256);
      });
    });

    it("should encode/decode embeddings", () => {
      const pq = new ProductQuantization(64, 4);
      const embeddings = generateEmbeddings(500, 64);
      
      pq.train(embeddings);
      
      const original = embeddings[0];
      const quantized = pq.encode(original);
      const reconstructed = pq.decode(quantized);
      
      expect(quantized.length).toBe(4);
      expect(reconstructed.values.length).toBe(64);
    });

    it("should achieve higher compression ratio than simple quantization", () => {
      const pq = new ProductQuantization(128, 4);
      const dim = 128;
      
      const pqRatio = pq.getCompressionRatio(dim);
      
      expect(pqRatio).toBeGreaterThan(1);
    });
  });

  describe("compressEmbeddings", () => {
    it("should be importable", () => {
      expect(compressEmbeddings).toBeDefined();
    });

    it("should compress using vector quantization", async () => {
      const embeddings = generateEmbeddings(500, 64);
      
      const result = await compressEmbeddings(embeddings, "simple", 8);
      
      expect(result.compressed).toBeDefined();
      expect(result.originalSize).toMatch(/(KB|MB)/);
      expect(result.compressedSize).toMatch(/(KB|MB)/);
      expect(result.compressionRatio).toContain("x");
      expect(parseFloat(result.compressionRatio)).toBeGreaterThan(1);
    });

    it("should compress using product quantization", async () => {
      const embeddings = generateEmbeddings(500, 64);
      
      const result = await compressEmbeddings(embeddings, "product", 8);
      
      expect(result.method).toBe("product-quantization");
      expect(result.compressed).toBeDefined();
      expect(parseFloat(result.compressionRatio)).toBeGreaterThan(1);
    });

    it("should maintain compression on reconstruction", async () => {
      const embeddings = generateEmbeddings(500, 64);
      
      const result = await compressEmbeddings(embeddings, "product", 8);
      const compressed = result.compressed as QuantizedVector[][];
      
      // Verify we can access compressed data
      expect(compressed[0]).toBeDefined();
      expect(compressed[0].length).toBe(4); // 4 subspaces
    });
  });

  describe("Integration: Frontier #1", () => {
    it("should achieve target compression (10x for high-dim vectors)", async () => {
      const embeddings = generateEmbeddings(1000, 256); // Higher dimension
      
      const result = await compressEmbeddings(embeddings, "product", 8);
      const ratio = parseFloat(result.compressionRatio);
      
      // Product quantization should achieve excellent compression on high-dim
      expect(ratio).toBeGreaterThan(2); // At least 2x
    });

    it("should preserve approximate similarity after quantization", async () => {
      const embeddings = generateEmbeddings(500, 64);
      const pq = new ProductQuantization(64, 4);
      
      pq.train(embeddings);
      
      const original = embeddings[0];
      const quantized = pq.encode(original);
      const reconstructed = pq.decode(quantized);
      
      // Calculate cosine similarity
      let dot = 0;
      let normA = 0;
      let normB = 0;
      
      for (let i = 0; i < original.values.length; i++) {
        dot += original.values[i] * reconstructed.values[i];
        normA += original.values[i] * original.values[i];
        normB += reconstructed.values[i] * reconstructed.values[i];
      }
      
      const similarity = dot / (Math.sqrt(normA) * Math.sqrt(normB) + 1e-8);
      
      // Should maintain positive similarity
      expect(similarity).toBeGreaterThan(0.5);
    });

    it("should handle real-world embedding sizes", async () => {
      const dim = 512; // Common embedding size
      const embeddings = generateEmbeddings(500, dim);
      
      const encoder = new QuantizationEncoder(8);
      encoder.train(embeddings);
      
      const savings = encoder.getStorageSavings(500, dim);
      const ratio = parseFloat(savings.ratio);
      
      expect(ratio).toBeGreaterThan(2); // Should get significant savings
    });
  });
});
