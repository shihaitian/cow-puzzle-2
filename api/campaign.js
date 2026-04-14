import { getCampaignConfig } from '../server/campaign.js';

export default function handler(req, res) {
  const level = parseInt(req.query.level) || 1;
  res.json(getCampaignConfig(level));
}
