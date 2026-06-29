import { Hono } from 'hono';
import { createPost } from '../core/post';

export const scheduler = new Hono();

scheduler.post('/daily-post', async (c) => {
  try {
    console.log('[Scheduler] Running daily mathGauge post creation...');
    const post = await createPost();
    console.log(`[Scheduler] Daily post successfully created! ID: ${post.id}`);
    
    return c.json(
      {
        status: 'success',
        message: `Daily post created successfully with ID: ${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`[Scheduler] Failed to create daily post: ${error}`);
    return c.json(
      {
        status: 'error',
        message: 'Failed to create daily post',
      },
      500
    );
  }
});
