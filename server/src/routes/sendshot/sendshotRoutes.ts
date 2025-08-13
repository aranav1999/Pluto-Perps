// server/src/routes/sendshot/sendshotRoutes.ts

import { Router } from 'express';
import {
  launchTokenController,
  launchTokenFrontendSignedController,
  claimKeypairController,
  getPendingFeesController,
  claimCreatorFeesController,
  getPresignedPinataUrlController,
} from '../../controllers/sendshotController';

const sendshotRouter = Router();

// Token launch endpoints
sendshotRouter.post('/launch', launchTokenController);
sendshotRouter.post('/launch-frontend-signed', launchTokenFrontendSignedController);
sendshotRouter.post('/claim-keypair', claimKeypairController);
sendshotRouter.post('/get-presigned-pinata-url', getPresignedPinataUrlController);

// Fee management endpoints
// Backward-compatible: expose both /pending-fee and /pending-fees
sendshotRouter.post('/pending-fee', getPendingFeesController);
sendshotRouter.post('/pending-fees', getPendingFeesController);
sendshotRouter.post('/claim-fees', claimCreatorFeesController);

export { sendshotRouter }; 