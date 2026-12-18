import { Router } from 'express';
import {
  deleteEvent,
  getEventById,
  listReplays,
  replayEvent,
} from '../controllers/eventController.js';
import { validateBody } from '../middleware/validate.js';
import { replayEventSchema } from '../utils/validators.js';

const router = Router();

router.get('/replays', listReplays);
router.get('/events/:eventId', getEventById);
router.delete('/events/:eventId', deleteEvent);
router.post('/events/:eventId/replay', validateBody(replayEventSchema), replayEvent);

export default router;
