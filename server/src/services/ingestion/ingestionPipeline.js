import { v4 as uuidv4 } from 'uuid';
import { Movie } from '../../models/Movie.js';
import { MovieChunk } from '../../models/MovieChunk.js';
import { IngestionJob } from '../../models/IngestionJob.js';
import { embeddingService } from '../embeddings/embeddingService.js';

export class IngestionPipeline {
  /**
   * Ingest a movie into Supabase and build its semantic vector index
   */
  async ingestMovie(movieData, options = { forceReingest: false }) {
    const startTime = Date.now();
    const jobId = `job_${uuidv4().slice(0, 8)}`;

    const jobMetadata = {
      source: 'TMDB & Curated Movie Knowledge Base',
      embeddingModel: 'whatif-semantic-v1',
      durationMs: 0,
    };

    let job = await IngestionJob.create({
      jobId,
      movieId: movieData.movieId,
      movieTitle: movieData.title,
      status: 'processing',
      stage: 'metadata_fetch',
      chunksCreated: 0,
      errorLogs: [],
      metadata: jobMetadata,
    });

    try {
      // 1. Check existing movie
      let movie = await Movie.findByMovieId(movieData.movieId);

      if (movie && !options.forceReingest) {
        // If movie already exists with verified chunks, return it
        const existingChunks = await MovieChunk.countByMovieId(movieData.movieId);
        if (existingChunks > 0) {
          job = await IngestionJob.updateByJobId(jobId, {
            status: 'completed',
            stage: 'completed',
            chunksCreated: existingChunks,
            metadata: { ...jobMetadata, durationMs: Date.now() - startTime },
          });
          return { movie, job, chunksCreated: existingChunks, status: 'already_ingested' };
        }
      }

      // 2. Upsert Movie Record
      movie = await Movie.upsert(movieData);

      await IngestionJob.updateByJobId(jobId, { stage: 'chunking' });

      // 3. Clear existing chunks if re-ingesting
      await MovieChunk.deleteByMovieId(movie.movieId);

      // 4. Generate structured semantic chunks
      const rawChunks = [];

      // A. Plot summary chunks
      const plotParagraphs = (movie.plotSummary || '')
        .split('\n\n')
        .map(p => p.trim())
        .filter(p => p.length > 50);

      plotParagraphs.forEach((paragraph, idx) => {
        rawChunks.push({
          movieId: movie.movieId,
          chunkIndex: rawChunks.length,
          sectionType: 'plot',
          chunkText: paragraph,
          metadata: {
            characters: (movie.characters || []).map(c => c.name),
            events: [`Plot Narrative Act ${idx + 1}`],
            importance: idx === 0 || idx === plotParagraphs.length - 1 ? 'high' : 'medium',
          },
          sourceAttribution: movie.sourceAttribution || {
            source: 'Curated Screenplay Lore',
            license: 'RAG Knowledge Base',
          },
        });
      });

      // B. Character & relationship chunks
      if (movie.characters && movie.characters.length > 0) {
        const charOverview = movie.characters
          .map(c => `${c.name} (${c.role}, played by ${c.actor}): ${c.summary}. Key relationships: ${c.relationships?.join(', ') || 'Independent'}. Key traits: ${c.traits?.join(', ')}.`)
          .join('\n\n');

        rawChunks.push({
          movieId: movie.movieId,
          chunkIndex: rawChunks.length,
          sectionType: 'character',
          chunkText: `MAIN CHARACTERS & RELATIONSHIPS IN "${movie.title}":\n${charOverview}`,
          metadata: {
            characters: movie.characters.map(c => c.name),
            events: ['Character Roster'],
            importance: 'high',
          },
          sourceAttribution: movie.sourceAttribution,
        });
      }

      // C. Canon turning points
      if (movie.canonEvents && movie.canonEvents.length > 0) {
        movie.canonEvents.forEach(evt => {
          rawChunks.push({
            movieId: movie.movieId,
            chunkIndex: rawChunks.length,
            sectionType: 'turning_point',
            chunkText: `CANON TURNING POINT [${evt.title}]: ${evt.description} Significance: ${evt.significance}. Involved characters: ${evt.charactersInvolved?.join(', ')}. Suggested Divergence: ${evt.suggestedWhatIf || 'None'}.`,
            metadata: {
              characters: evt.charactersInvolved || [],
              events: [evt.title],
              importance: 'high',
            },
            sourceAttribution: movie.sourceAttribution,
          });
        });
      }

      // D. World Rules & Universe Lore
      if (movie.worldRules && movie.worldRules.length > 0) {
        const rulesText = movie.worldRules.map((r, i) => `Rule #${i + 1}: ${r}`).join('\n');
        rawChunks.push({
          movieId: movie.movieId,
          chunkIndex: rawChunks.length,
          sectionType: 'world_rule',
          chunkText: `CANON UNIVERSE RULES FOR "${movie.title}":\n${rulesText}`,
          metadata: {
            characters: [],
            events: ['World Lore'],
            importance: 'high',
          },
          sourceAttribution: movie.sourceAttribution,
        });
      }

      // 5. Generate semantic embeddings in batch
      await IngestionJob.updateByJobId(jobId, { stage: 'embedding_generation' });

      for (const chunk of rawChunks) {
        chunk.embedding = await embeddingService.generateEmbedding(chunk.chunkText);
        chunk.embeddingModel = embeddingService.modelName;
      }

      // 6. Insert all chunks
      await IngestionJob.updateByJobId(jobId, { stage: 'indexing' });
      await MovieChunk.insertMany(rawChunks);

      // 7. Update movie metadata
      movie = await Movie.updateByMovieId(movie.movieId, {
        chunkCount: rawChunks.length,
        dataStatus: 'verified',
        plotChunksAvailable: rawChunks.length > 0,
      });

      job = await IngestionJob.updateByJobId(jobId, {
        status: 'completed',
        stage: 'completed',
        chunksCreated: rawChunks.length,
        metadata: { ...jobMetadata, durationMs: Date.now() - startTime },
      });

      return {
        movie,
        job,
        chunksCreated: rawChunks.length,
        status: 'ingested_successfully',
      };
    } catch (error) {
      try {
        await IngestionJob.updateByJobId(jobId, {
          status: 'failed',
          stage: 'error',
          errorLogs: [{ message: error.message, timestamp: new Date().toISOString() }],
          metadata: { ...jobMetadata, durationMs: Date.now() - startTime },
        });
      } catch {
        // Preserve original error
      }
      throw error;
    }
  }

  /**
   * Seed all pre-configured movies
   */
  async seedAllMovies(moviesList) {
    const results = [];
    for (const movieData of moviesList) {
      try {
        const res = await this.ingestMovie(movieData, { forceReingest: false });
        results.push({ movieId: movieData.movieId, title: movieData.title, status: res.status, chunks: res.chunksCreated });
      } catch (err) {
        console.error(`Failed to seed ${movieData.title}:`, err.message);
        results.push({ movieId: movieData.movieId, title: movieData.title, status: 'error', error: err.message });
      }
    }
    return results;
  }
}

export const ingestionPipeline = new IngestionPipeline();
