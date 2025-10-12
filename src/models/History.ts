export interface History {
  id: string;
  playerId: string;
  action: string;
  level?: number;
  score?: number;
  errors?: number;
  timestamp: string;
}
