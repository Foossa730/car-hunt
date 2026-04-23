import type { Server } from 'socket.io';
import { Room } from './Room.js';
import { generateRoomCode } from './roomCodes.js';

export class RoomManager {
  private rooms = new Map<string, Room>();
  private playerToRoom = new Map<string, string>();

  constructor(private io: Server) {}

  createRoom(hostId: string, roundDurationSec: number): Room {
    const code = generateRoomCode(new Set(this.rooms.keys()));
    const room = new Room({
      code,
      hostId,
      roundDurationSec,
      emit: (event, payload) => this.io.to(code).emit(event, payload),
    });
    this.rooms.set(code, room);
    return room;
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  getRoomForPlayer(playerId: string): Room | undefined {
    const code = this.playerToRoom.get(playerId);
    return code ? this.rooms.get(code) : undefined;
  }

  bindPlayer(playerId: string, code: string): void {
    this.playerToRoom.set(playerId, code);
  }

  unbindPlayer(playerId: string): void {
    const code = this.playerToRoom.get(playerId);
    this.playerToRoom.delete(playerId);
    if (!code) return;
    const room = this.rooms.get(code);
    if (!room) return;
    room.removePlayer(playerId);
    if (room.isEmpty()) {
      room.destroy();
      this.rooms.delete(code);
    }
  }
}
