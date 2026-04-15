package game

import (
	"sync"
	"time"
)

type Position struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

type Player struct {
	ID       string   `json:"id"`
	Username string   `json:"username"`
	Pos      Position `json:"pos"`
	Color    string   `json:"color"`
}

type GameState struct {
	mu      sync.RWMutex
	Players map[string]*Player
}

func NewGameState() *GameState {
	return &GameState{
		Players: make(map[string]*Player),
	}
}

func (s *GameState) AddPlayer(id, username, color string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.Players[id] = &Player{
		ID:       id,
		Username: username,
		Pos:      Position{X: 400, Y: 300},
		Color:    color,
	}
}

func (s *GameState) RemovePlayer(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.Players, id)
}

func (s *GameState) MovePlayer(id string, dx, dy float64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if p, ok := s.Players[id]; ok {
		p.Pos.X += dx
		p.Pos.Y += dy
	}
}

func (s *GameState) GetStateSnapshot() map[string]*Player {
	s.mu.RLock()
	defer s.mu.RUnlock()
	
	// Deep copy to avoid race conditions during serialization
	snapshot := make(map[string]*Player)
	for k, v := range s.Players {
		snapshot[k] = &Player{
			ID:       v.ID,
			Username: v.Username,
			Pos:      v.Pos,
			Color:    v.Color,
		}
	}
	return snapshot
}

func (s *GameState) RunLoop() {
	ticker := time.NewTicker(time.Second / 30) // 30 TPS
	defer ticker.Stop()

	for {
		<-ticker.C
		// In a more complex game, physics and collision would be processed here
	}
}
