// Rooms, in one process: the seam a network service will fill later.
//
// A room is a scope's worth of members passing small state messages through
// the host. The hub here keeps rooms in memory, so a game written for rooms
// plays today against members in the same page (the development host's bots)
// and later against children elsewhere, with no change to the game. Size and
// rate limits are the session's job (`host.ts`), not the hub's: whatever is
// behind a `RoomLink`, the game meets the same limits.

import type { Member, RoomScope } from "./contract.ts"
import type { RoomLink } from "./host.ts"

export type RoomHub = {
  /** Join the scope's room as a new member. */
  join(scope: RoomScope, who: { readonly avatar: readonly string[] | null; readonly label: string | null }): RoomLink
}

type Seat = {
  member: Member
  onMembers: Set<(members: readonly Member[]) => void>
  onState: Set<(from: string, state: readonly number[]) => void>
}

export function createRoomHub(): RoomHub {
  const rooms = new Map<RoomScope, { id: string; seats: Map<string, Seat> }>()
  let nextMember = 1
  let nextRoom = 1

  const tell = (seats: Map<string, Seat>) => {
    const members = [...seats.values()].map((seat) => seat.member)
    for (const seat of [...seats.values()]) {
      for (const listener of [...seat.onMembers]) {
        try {
          listener(members)
        } catch (error) {
          console.error("[arcade] a room members listener threw", error)
        }
      }
    }
  }

  return {
    join(scope, who) {
      let room = rooms.get(scope)
      if (!room) {
        room = { id: `room-${nextRoom++}`, seats: new Map() }
        rooms.set(scope, room)
      }
      const { id, seats } = room
      const self = `m-${nextMember++}`
      const seat: Seat = {
        member: { id: self, avatar: who.avatar, label: who.label },
        onMembers: new Set(),
        onState: new Set(),
      }
      seats.set(self, seat)
      // Told after the caller has had a chance to subscribe.
      queueMicrotask(() => tell(seats))
      let left = false
      return {
        room: id,
        self,
        // Who is here now: a subscriber that arrives after a join still sees it.
        get members() {
          return [...seats.values()].map((entry) => entry.member)
        },
        send(state) {
          if (left) return
          const copy = [...state]
          for (const [member, other] of seats) {
            if (member === self) continue
            for (const listener of [...other.onState]) {
              try {
                listener(self, copy)
              } catch (error) {
                console.error("[arcade] a room state listener threw", error)
              }
            }
          }
        },
        leave() {
          if (left) return
          left = true
          seats.delete(self)
          if (seats.size === 0) rooms.delete(scope)
          else tell(seats)
        },
        onMembers(listener) {
          seat.onMembers.add(listener)
        },
        onState(listener) {
          seat.onState.add(listener)
        },
      }
    },
  }
}
