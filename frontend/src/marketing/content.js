// Website copy. Every statement here matches what the app's code does today.
// When a new publisher ships (X, LinkedIn, ...), add it here.
import { Sparkles, CalendarClock, Inbox, BarChart3, Link2, FileText, PenLine, ImagePlus, Send } from 'lucide-react';

export const PUBLISH_TO = ['Facebook', 'Instagram', 'YouTube', 'Snapchat'];
export const INSIGHTS_FROM = ['Facebook', 'Instagram', 'YouTube'];

export const MODULES = [
  {
    id: 'agent', icon: Sparkles, shot: 'agent', tag: 'AI Agent', group: 'Create',
    title: 'Ask for a post in one sentence, then approve it',
    text: 'Type what you need, like "a Christmas offer for my café with an image, for Instagram and Facebook". The AI Agent checks what is trending and which channels you have connected, writes the caption and hashtags, creates the image or video and prepares the post as a ready card. Nothing goes out until you approve it.',
    points: ['Checks trends and your connected channels first', 'Captions and hashtags in your tone and language', 'Creates or enhances images, makes short videos', 'Schedules for the time you ask — after you approve'],
    alt: 'AI Agent chat creating a Christmas post with a generated image',
  },
  {
    id: 'create', icon: PenLine, shot: 'create', tag: 'Create post', group: 'Create',
    title: 'Start from a trend, finish with AI suggestions',
    text: 'The post editor shows what is trending on Google, YouTube, Instagram and Facebook, plus upcoming festivals. Pick one, choose a tone and language, and click Suggest: titles, captions and hashtags appear under each field. Click one to use it, or write your own.',
    points: ['"Trending in India" topics right above the title', 'Tones: friendly, professional, witty and more', 'English, Hindi or Hinglish', '"Improve caption" rewrites your own draft'],
    alt: 'Create post screen with trending topics and AI suggestions',
  },
  {
    id: 'aimedia', icon: ImagePlus, shot: 'media', tag: 'AI images and videos', group: 'Create',
    title: 'No designer? Generate the photo or video',
    text: 'Upload your own photos and videos, or click "Generate photo or video with AI". Describe the picture, or let the AI write the prompt from your post, pick the shape for the platform and it lands straight in your post.',
    points: ['Photos: square, portrait 4:5, story 9:16, landscape 16:9', 'Videos: 9:16 for Reels and Shorts, 16:9 for YouTube', '"Write it from my post" fills the prompt for you', 'Your own uploads up to 100 MB'],
    alt: 'Media attachments with upload area and Generate photo or video with AI button',
  },
  {
    id: 'publish', icon: Send, shot: 'publish', tag: 'Multi-platform publishing', group: 'Plan and publish',
    title: 'One click, many platforms, many channels',
    text: `Every page, account and channel you connect appears in one Destinations list. Tick as many as you want across ${PUBLISH_TO.join(', ')}, then publish now, save a draft or set a date and time. One click sends the post to all of them.`,
    points: ['Several Facebook Pages, Instagram accounts and YouTube channels at once', 'Several images become an Instagram carousel or a Facebook multi-photo post', 'Formats per post: Facebook post, Instagram Reel 9:16, YouTube video and more', 'Publish now, draft or schedule'],
    alt: 'Destinations list with Facebook, Instagram and YouTube, and publishing options',
  },
  {
    id: 'scheduler', icon: CalendarClock, shot: 'scheduler', tag: 'Scheduler', group: 'Plan and publish',
    title: 'See your whole month on one calendar',
    text: 'Plan posts ahead and let them publish on their own, even when you are offline. Scheduled, published, draft and failed posts sit side by side, so gaps and problems are easy to spot. Click a day to edit, publish now or delete.',
    points: ['Calendar and list views', 'A "Next up" list of what goes out soon', 'Edit, publish now or delete any scheduled post', 'Automatic publishing at the time you pick'],
    alt: 'Content calendar showing scheduled and published posts for December',
  },
  {
    id: 'posts', icon: FileText, shot: 'posts', tag: 'Posts', group: 'Plan and publish',
    title: 'Every post and where it went',
    text: 'All your posts in one list, with filters for platform, page and status. Each post has a publishing audit log: which page it reached, at what time, who published it, and a link to the live post. If one channel failed, retry just that one.',
    points: ['Drafts, scheduled and published filters', 'Delivery time and status for every page', '"View on Instagram / Facebook / YouTube" links', 'Retry a failed channel, edit or delete'],
    alt: 'Posts list with publishing audit log for each channel',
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
    text: 'Followers, reach and engagement from your Facebook Pages, Instagram and YouTube, over 7, 30 or 90 days — total and per account.',
    points: ['Total followers, reach, engagement and posts', 'Follower growth by platform', 'Likes, comments and shares compared', 'A per-account breakdown'],
    alt: 'Analytics dashboard with follower growth and engagement charts',
  },
  {
    id: 'accounts', icon: Link2, shot: 'accounts', tag: 'Accounts', group: 'Manage',
    title: 'Keep every page and channel together',
    text: 'Connect several pages, profiles and channels for each platform, even from different Facebook logins. If a platform ever signs an account out, the card says "Reconnect needed" so you can fix it in one click.',
    points: ['Multiple Facebook Pages, Instagram accounts and YouTube channels', 'Follower counts at a glance', '"Reconnect needed" alerts with a one-click fix', 'Official platform sign-in — we never see your social passwords'],
    alt: 'Connected accounts screen with Facebook and Instagram pages',
  },
];

export const FAQ = [
  ['Which platforms can I publish to?', `${PUBLISH_TO.join(', ')}. Publishing to X, LinkedIn and other networks is not available yet.`],
  ['Does anything get posted without my approval?', 'No. The AI Agent prepares the post and waits for you to confirm it. Scheduled posts go out only at the time you set.'],
  ['What uses AI credits?', 'AI-written posts, AI images, photo enhancement and AI videos. Manual posting, scheduling, the inbox and analytics never use credits.'],
  ['Which payment methods do you accept?', 'Payments are processed by Razorpay, with UPI, cards, net banking and wallets.'],
  ['Where do the analytics and inbox data come from?', `Directly from your connected ${INSIGHTS_FROM.join(', ')} accounts.`],
  ['Can I post to several pages and channels with one click?', 'Yes. Tick every Facebook Page, Instagram account, YouTube channel and Snapchat profile you want in Destinations, and one click publishes to all of them — now or at the time you set.'],
  ['Why does an account sometimes say "Reconnect needed"?', 'Facebook, Instagram and Google sign an app out when the account password changes, after a security check, or when access is removed in their settings. No app can renew that sign-in on its own, so SocialJug flags the account and you reconnect it in one click.'],
  ['Do I get a GST invoice?', 'Yes. Every payment has an invoice you can view and download from the Invoices page. Add your business name, address and GSTIN to have them printed on it.'],
];
