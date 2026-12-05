import { createSubscribeHandler, toVercelHandler } from '@brianlusina/server';

/** Adds a newsletter subscriber to the Resend audience. */
export default toVercelHandler(createSubscribeHandler());
