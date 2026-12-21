import { createSubscribeHandler, toVercelHandler } from '@journal/server';

/** Adds a newsletter subscriber to the Resend audience. */
export default toVercelHandler(createSubscribeHandler());
