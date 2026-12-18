import { Router } from 'express';
import {
  createBucket,
  deleteBucket,
  getBucketById,
  listBuckets,
  updateBucket,
} from '../controllers/bucketController.js';
import { listEventsByBucket, sendSampleEvent } from '../controllers/eventController.js';
import { validateBody } from '../middleware/validate.js';
import {
  createBucketSchema,
  sampleEventSchema,
  updateBucketSchema,
} from '../utils/validators.js';

const router = Router();

router.get('/', listBuckets);
router.post('/', validateBody(createBucketSchema), createBucket);
router.get('/:id', getBucketById);
router.patch('/:id', validateBody(updateBucketSchema), updateBucket);
router.delete('/:id', deleteBucket);

// Nested bucket event routes
router.get('/:bucketId/events', listEventsByBucket);
router.post('/:bucketId/sample', validateBody(sampleEventSchema), sendSampleEvent);

export default router;
