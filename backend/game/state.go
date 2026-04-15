package game

import (
	"fmt"
	"math"
	"math/rand"
	"sync"
	"time"
)

const (
	MapWidth   = 2000.0
	MapHeight  = 2000.0
	SegmentGap = 15.0
	StartSegs  = 5
	BaseSpeed  = 5.0
	MaxFood    = 200
)

type Position struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

type FoodItem struct {
	ID    string   `json:"id"`
	Pos   Position `json:"pos"`
	Color string   `json:"color"`
	Value int      `json:"value"`
}

type Player struct {
	ID       string     `json:"id"`
	Username string     `json:"username"`
	Segments []Position `json:"segments"` // segments[0] is the head
	Color    string     `json:"color"`
	Angle    float64    `json:"angle"` // current heading in radians
	Speed    float64    `json:"speed"`
	Score    int        `json:"score"`
}

type GameState struct {
	mu      sync.RWMutex
	Players map[string]*Player
	Food    map[string]FoodItem
	nextFid int
}

func NewGameState() *GameState {
	s := &GameState{
		Players: make(map[string]*Player),
		Food:    make(map[string]FoodItem),
	}
	s.spawnInitialFood()
	return s
}

func (s *GameState) spawnInitialFood() {
	for i := 0; i < MaxFood; i++ {
		s.spawnFood(1, randomColor())
	}
}

func (s *GameState) spawnFood(val int, color string) {
	s.nextFid++
	id := fmt.Sprintf("f%d", s.nextFid)
	s.Food[id] = FoodItem{
		ID: id,
		Pos: Position{
			X: rand.Float64() * MapWidth,
			Y: rand.Float64() * MapHeight,
		},
		Color: color,
		Value: val,
	}
}

func randomColor() string {
	colors := []string{"#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899"}
	return colors[rand.Intn(len(colors))]
}

func (s *GameState) AddPlayer(id, username, color string) {
	s.mu.Lock()
	defer s.mu.Unlock()

	startX := rand.Float64()*(MapWidth-200) + 100
	startY := rand.Float64()*(MapHeight-200) + 100
	
	segs := make([]Position, StartSegs)
	for i := 0; i < StartSegs; i++ {
		segs[i] = Position{X: startX, Y: startY + float64(i)*SegmentGap}
	}

	// random starting angle
	angle := rand.Float64() * math.Pi * 2

	s.Players[id] = &Player{
		ID:       id,
		Username: username,
		Segments: segs,
		Color:    color,
		Angle:    angle,
		Speed:    BaseSpeed,
		Score:    0,
	}
}

func (s *GameState) RemovePlayer(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.Players, id)
}

func (s *GameState) SteerPlayer(id string, angle float64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if p, ok := s.Players[id]; ok {
		p.Angle = angle
	}
}

func (s *GameState) GetStateSnapshot() map[string]interface{} {
	s.mu.RLock()
	defer s.mu.RUnlock()
	
	// Deep copy players
	players := make(map[string]*Player)
	for k, v := range s.Players {
		segsCopy := make([]Position, len(v.Segments))
		copy(segsCopy, v.Segments)
		players[k] = &Player{
			ID:       v.ID,
			Username: v.Username,
			Segments: segsCopy,
			Color:    v.Color,
			Angle:    v.Angle,
			Speed:    v.Speed,
			Score:    v.Score,
		}
	}

	// Deep copy food
	foodCopy := make([]FoodItem, 0, len(s.Food))
	for _, f := range s.Food {
		foodCopy = append(foodCopy, f)
	}

	return map[string]interface{}{
		"players": players,
		"food":    foodCopy,
	}
}

func (s *GameState) RunLoop() {
	ticker := time.NewTicker(time.Second / 30) // 30 TPS
	defer ticker.Stop()

	for {
		<-ticker.C
		s.tick()
	}
}

func (s *GameState) tick() {
	s.mu.Lock()
	defer s.mu.Unlock()

	deaths := []string{}
	newFoods := []FoodItem{}

	for id, p := range s.Players {
		// 1. Move Head forward
		head := p.Segments[0]
		head.X += math.Cos(p.Angle) * p.Speed
		head.Y += math.Sin(p.Angle) * p.Speed

		// Clamp to map bounds (no dying on bounds for now, just slide)
		if head.X < 0 { head.X = 0 }
		if head.X > MapWidth { head.X = MapWidth }
		if head.Y < 0 { head.Y = 0 }
		if head.Y > MapHeight { head.Y = MapHeight }

		p.Segments[0] = head

		// 2. Move body segments to follow
		for i := 1; i < len(p.Segments); i++ {
			dx := p.Segments[i-1].X - p.Segments[i].X
			dy := p.Segments[i-1].Y - p.Segments[i].Y
			dist := math.Sqrt(dx*dx + dy*dy)
			if dist > SegmentGap {
				p.Segments[i].X += (dx / dist) * (dist - SegmentGap)
				p.Segments[i].Y += (dy / dist) * (dist - SegmentGap)
			}
		}

		// 3. Check Food collisions
		headRad := 15.0
		for fid, f := range s.Food {
			fdx := head.X - f.Pos.X
			fdy := head.Y - f.Pos.Y
			fdist := math.Sqrt(fdx*fdx + fdy*fdy)
			if fdist < headRad+10.0 { // food approx 10 rad
				// Eat food
				delete(s.Food, fid)
				p.Score += f.Value
				// Grow segments
				if p.Score%5 == 0 { // every 5 score
					tail := p.Segments[len(p.Segments)-1]
					p.Segments = append(p.Segments, tail)
				}
				// Respawn
				s.spawnFood(1, randomColor())
			}
		}

		// 4. Check Snake-Snake collisions (head vs other bodies)
		for otherId, otherP := range s.Players {
			if id == otherId { continue } // don't collide with self immediately (could check i>10 if we wanted)
			
			collided := false
			for _, seg := range otherP.Segments {
				sdx := head.X - seg.X
				sdy := head.Y - seg.Y
				sdist := math.Sqrt(sdx*sdx + sdy*sdy)
				if sdist < headRad+10.0 { // hit
					collided = true
					break
				}
			}
			if collided {
				deaths = append(deaths, id)
				// Drop food along snake body
				for i := 0; i < len(p.Segments); i += 2 {
					newFoods = append(newFoods, FoodItem{
						Pos:   p.Segments[i],
						Color: p.Color,
						Value: 2,
					})
				}
				break
			}
		}
	}

	// Process deaths
	for _, id := range deaths {
		delete(s.Players, id)
	}
	
	// Add new food
	for _, f := range newFoods {
		s.nextFid++
		fid := fmt.Sprintf("fd%d", s.nextFid)
		f.ID = fid
		s.Food[fid] = f
	}
}
