// Website copy. Every statement here matches what the app's code does today.
// When a new publisher ships (X, LinkedIn, ...), add it here.
import { Sparkles, CalendarClock, Inbox, BarChart3, Link2, FileText } from 'lucide-react';

export const PUBLISH_TO = ['Facebook', 'Instagram', 'YouTube', 'Snapchat'];
export const INSIGHTS_FROM = ['Facebook', 'Instagram', 'YouTube'];

export const MODULES = [
  {
    id: 'agent', icon: Sparkles, shot: 'agent', tag: 'AI Agent', group: 'Create',
    title: 'Ask for a post, then approve it',
    text: 'Describe what you need in plain words. The AI Agent writes captions, creates or enhances images, makes short videos and prepares the post. Nothing goes out until you approve it.',
    points: ['Captions and hashtags in your chosen tone and language', 'AI images and photo enhancement', 'Short vertical videos for Reels and Shorts (plans with video credits)'],
    alt: 'AI Agent screen with suggested prompts for posts, images, videos and scheduling',
  },
  {
    id: 'scheduler', icon: CalendarClock, shot: 'scheduler', tag: 'Scheduler', group: 'Plan and publish',
    title: 'See your whole month on one calendar',
    text: 'Plan posts ahead and let them publish on their own. Scheduled, published and draft posts sit side by side, so gaps are easy to spot.',
    points: ['Calendar and list views', 'A "Next up" list of what goes out soon', 'Automatic publishing at the time you pick'],
    alt: 'Content calendar showing scheduled and published posts for December',
  },
  {
    id: 'posts', icon: FileText, shot: 'posts', tag: 'Posts', group: 'Plan and publish',
    title: 'Write once, publish to several channels',
    text: `Compose one post and send it to ${PUBLISH_TO.join(', ')}. Filter by platform, page or status, and see where each post was delivered.`,
    points: ['Drafts, scheduled and published filters', 'Delivery status for every channel', 'YouTube title, tags and privacy settings'],
    alt: 'Posts list with publishing status for each channel',
  },
  {
    id: 'inbox', icon: Inbox, shot: 'inbox', tag: 'Inbox', group: 'Engage',
    title: 'Reply to comments from one inbox',
    text: 'Comments from Facebook, Instagram and YouTube arrive in one list. Open one, see the post it belongs to, and reply without switching apps.',
    points: ['Unread counts by platform', 'The original post shown above each comment', 'Public replies sent from the app'],
    alt: 'Inbox with comments from Facebook, Instagram and YouTube and a reply box',
  },
  {
    id: 'analytics', icon: BarChart3, shot: 'analytics', tag: 'Analytics', group: 'Measure',
    title: 'Know what is working',
    text: 'Followers, reach and engagement from your Facebook Pages, Instagram and YouTube, over 7, 30 or 90 days.',
    points: ['Follower growth by platform', 'Likes, comments and shares compared', 'A per-account breakdown'],
    alt: 'Analytics dashboard with follower growth and engagement charts',
  },
  {
    id: 'accounts', icon: Link2, shot: 'accounts', tag: 'Accounts', group: 'Manage',
    title: 'Keep every page and channel together',
    text: 'Connect several pages, profiles and channels for each platform. Add or disconnect them whenever you like.',
    points: ['Multiple Facebook Pages and YouTube channels', 'Follower counts at a glance', 'Official platform sign-in, so we never see your social passwords'],
    alt: 'Connected accounts screen with Facebook, Instagram, YouTube and other profiles',
  },
];

export const FAQ = [
  ['Which platforms can I publish to?', `${PUBLISH_TO.join(', ')}. Publishing to X, LinkedIn and other networks is not available yet.`],
  ['Does anything get posted without my approval?', 'No. The AI Agent prepares the post and waits for you to confirm it. Scheduled posts go out only at the time you set.'],
  ['What uses AI credits?', 'AI-written posts, AI images, photo enhancement and AI videos. Manual posting, scheduling, the inbox and analytics never use credits.'],
  ['Which payment methods do you accept?', 'Payments are processed by Razorpay, with UPI, cards, net banking and wallets.'],
  ['Where do the analytics and inbox data come from?', `Directly from your connected ${INSIGHTS_FROM.join(', ')} accounts.`],
];
