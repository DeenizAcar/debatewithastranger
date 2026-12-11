import topicsJson from '../data/topics.json';

export type Topic = { id: string; text: string; cat: 'fun' | 'tech' | 'life' | 'media' | 'philo' };

export const TOPICS: readonly Topic[] = topicsJson as Topic[];
