import { User } from '../models/User'
import { Player } from '../models/Player'
import { Admin } from '../models/Admin'
import { Progress } from '../models/Progress'
import { History } from '../models/History'
import { Level } from '../models/Level'

export function fetchUsers(): Promise<User[]>
export function fetchPlayers(): Promise<Player[]> // Pastikan tipe fetchPlayers mengembalikan array Player yang sesuai
export function fetchAdmins(): Promise<Admin[]>
export function fetchProgresses(): Promise<Progress[]>
export function fetchHistories(): Promise<History[]>
export function fetchLevels(): Promise<Level[]>

export interface ProgressMain {
  id_progress_main: string;
  id_main: string;
  id_progress: string;
  id_login: string;
  status_penyelesaian: number;
  created_at: string;
  updated_at: string;
}

export interface ProgressDetail {
  id_progress: string;
  fk_id_level: string;
  nama_progress: string;
  jumlah_hadiah_koin: number;
  created_at: string;
  updated_at: string;
}

export interface Main {
  id_main: string;
  waktu_mulai: string;
  waktu_berakhir: string;
  created_at: string;
  updated_at: string;
}

export interface KesalahanPlay {
  id_kesalahan: string;
  id_progress: string;
  tipe_kesalahan: string;
  jumlah_kesalahan: number;
  created_at: string;
  updated_at: string;
}

export interface Login {
  id_login: string;
  id_player: string;
  tanggal_login: string;
  created_at: string;
  updated_at: string;
}

export function fetchProgressMain(): Promise<ProgressMain[]>
export function fetchProgress(): Promise<ProgressDetail[]>
export function fetchMain(): Promise<Main[]>
export function fetchKesalahanPlay(): Promise<KesalahanPlay[]>
export function fetchLogin(): Promise<Login[]>
export function syncIgnore(): Promise<boolean>

