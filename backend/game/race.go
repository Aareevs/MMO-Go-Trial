package game

import (
	"math/rand"
	"sync"
	"time"
)

const (
	Gravity        = 0.6
	JumpVelocity   = -14.0
	MoveSpeed      = 6.0
	Friction       = 0.8
	MaxVelocityY   = 16.0
	PlayerSize     = 30.0
	TotalLevels    = 10
)

type Rect struct {
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
	Color  string  `json:"color"`
	IsLava bool    `json:"is_lava,omitempty"`
}

type RacePlayer struct {
	ID         string  `json:"id"`
	Username   string  `json:"username"`
	X          float64 `json:"x"`
	Y          float64 `json:"y"`
	VX         float64 `json:"vx"`
	VY         float64 `json:"vy"`
	Color      string  `json:"color"`
	IsGrounded bool    `json:"isGrounded"`
	Left       bool    `json:"-"`
	Right      bool    `json:"-"`
	Jump       bool    `json:"-"`
	Winner     bool    `json:"winner"`
	Dead       bool    `json:"dead"`
}

type LevelDef struct {
	Map     []Rect
	FinishX float64
}

type RaceState struct {
	mu           sync.RWMutex
	Players      map[string]*RacePlayer
	Levels       []LevelDef
	CurrentLevel int
	GameOver     bool
	WinnerName   string
}

func generateLevel(levelIdx int) LevelDef {
	var m []Rect
	
	// Start platform
	m = append(m, Rect{X: -200, Y: 500, Width: 600, Height: 50, Color: "#3f3f46"})
	currentX := 400.0
	currentY := 500.0
	
	// Generate platforms based on level difficulty
	numJumps := 3 + levelIdx*2
	for j := 0; j < numJumps; j++ {
		gapX := 50.0 + float64(levelIdx)*4.0 + rand.Float64()*30.0
		gapY := (rand.Float64()*80.0 - 40.0)
		
		if currentY+gapY < 200 { gapY = 40 }
		if currentY+gapY > 700 { gapY = -40 }
		
		platWidth := 150.0 - float64(levelIdx)*8.0
		if platWidth < 40 { platWidth = 40 }
		
		currentX += gapX
		currentY += gapY
		
		m = append(m, Rect{X: currentX, Y: currentY, Width: platWidth, Height: 20, Color: "#3f3f46"})

		// Sprinkle some floating lava blocks on higher levels
		if levelIdx > 3 && rand.Float64() > 0.6 {
			m = append(m, Rect{X: currentX + platWidth/2 - 10, Y: currentY - 60 - rand.Float64()*40, Width: 20, Height: 20, Color: "#ef4444", IsLava: true})
		}
		
		currentX += platWidth
	}
	
	// Massive floor lava pit
	m = append(m, Rect{X: -500, Y: 800, Width: currentX + 2000, Height: 200, Color: "#ef4444", IsLava: true})
	
	// Finish platform
	finishPlatX := currentX + 80.0
	m = append(m, Rect{X: finishPlatX, Y: currentY, Width: 400, Height: 50, Color: "#3f3f46"})
	
	return LevelDef{
		Map:     m,
		FinishX: finishPlatX + 150,
	}
}

func NewRaceState() *RaceState {
	levels := make([]LevelDef, TotalLevels)
	for i := 0; i < TotalLevels; i++ {
		levels[i] = generateLevel(i)
	}

	s := &RaceState{
		Players:      make(map[string]*RacePlayer),
		Levels:       levels,
		CurrentLevel: 0,
	}
	return s
}

func (s *RaceState) LoadLevel() {
	for _, p := range s.Players {
		p.Dead = false
		p.Winner = false
		p.X = 50 + rand.Float64()*50
		p.Y = 400
		p.VX = 0
		p.VY = 0
	}
}

func (s *RaceState) AddPlayer(id, username string) {
	s.mu.Lock()
	defer s.mu.Unlock()

	color := "#3b82f6" // watergirl default
	if len(s.Players)%2 == 0 {
		color = "#ef4444" // fireboy default
	}

	s.Players[id] = &RacePlayer{
		ID:       id,
		Username: username,
		X:        50 + float64(len(s.Players)*40),
		Y:        400,
		Color:    color,
	}
}

func (s *RaceState) RemovePlayer(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.Players, id)
}

func (s *RaceState) RestartPlayer(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if p, ok := s.Players[id]; ok {
		p.Dead = false
		p.X = 50 + float64(len(s.Players)*40)
		p.Y = 400
		p.VX = 0
		p.VY = 0
	}
}

func (s *RaceState) Input(id string, left, right, jump bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if p, ok := s.Players[id]; ok && !p.Dead && !s.GameOver {
		p.Left = left
		p.Right = right
		p.Jump = jump
	}
}

func (s *RaceState) GetSnapshot() map[string]interface{} {
	s.mu.RLock()
	defer s.mu.RUnlock()

	copyP := make(map[string]*RacePlayer)
	for k, v := range s.Players {
		copyP[k] = &RacePlayer{
			ID:         v.ID,
			Username:   v.Username,
			X:          v.X,
			Y:          v.Y,
			VX:         v.VX,
			VY:         v.VY,
			Color:      v.Color,
			IsGrounded: v.IsGrounded,
			Winner:     v.Winner,
			Dead:       v.Dead,
		}
	}

	activeLevel := s.Levels[0]
	if s.CurrentLevel < TotalLevels {
		activeLevel = s.Levels[s.CurrentLevel]
	}

	return map[string]interface{}{
		"type":    "race_update",
		"players": copyP,
		"map":     activeLevel.Map,
		"finishX": activeLevel.FinishX,
		"over":    s.GameOver,
		"level":   s.CurrentLevel + 1,
		"winner":  s.WinnerName,
	}
}

func (s *RaceState) RunLoop() {
	ticker := time.NewTicker(time.Second / 60)
	defer ticker.Stop()

	for {
		<-ticker.C
		s.tick()
	}
}

func (s *RaceState) tick() {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.GameOver {
		return
	}

	activeLevel := s.Levels[s.CurrentLevel]
	var roundWinner *RacePlayer

	for _, p := range s.Players {
		if p.Dead {
			continue
		}

		targetVX := 0.0
		if p.Left {
			targetVX = -MoveSpeed
		}
		if p.Right {
			targetVX = MoveSpeed
		}
		
		p.VX = targetVX

		if p.Jump && p.IsGrounded {
			p.VY = JumpVelocity
			p.IsGrounded = false
		}

		p.VY += Gravity
		if p.VY > MaxVelocityY {
			p.VY = MaxVelocityY
		}

		p.X += p.VX
		s.resolveCollisions(p, true, activeLevel.Map)

		p.Y += p.VY
		p.IsGrounded = false
		s.resolveCollisions(p, false, activeLevel.Map)

		// Instant kill on huge fall
		if p.Y > 1500 {
			p.Dead = true
		}

		if p.X > activeLevel.FinishX {
			roundWinner = p
		}
	}

	if roundWinner != nil {
		s.CurrentLevel++
		if s.CurrentLevel >= TotalLevels {
			s.GameOver = true
			s.WinnerName = roundWinner.Username
			// Everyone wins locally for rendering
			for _, p := range s.Players {
				p.Winner = true 
			}
		} else {
			// Instantly warp to start of the next map!
			s.LoadLevel()
		}
	}
}

func (s *RaceState) resolveCollisions(p *RacePlayer, horizontal bool, currentMap []Rect) {
	px, py, pw, ph := p.X, p.Y, PlayerSize, PlayerSize

	for _, block := range currentMap {
		bx, by, bw, bh := block.X, block.Y, block.Width, block.Height

		if px < bx+bw && px+pw > bx && py < by+bh && py+ph > by {
			if block.IsLava {
				p.Dead = true
				return
			}

			if horizontal {
				if p.VX > 0 {
					p.X = bx - pw
				} else if p.VX < 0 {
					p.X = bx + bw
				}
				p.VX = 0
			} else {
				if p.VY > 0 {
					p.Y = by - ph
					p.IsGrounded = true
				} else if p.VY < 0 {
					p.Y = by + bh
				}
				p.VY = 0
			}
			
			px, py = p.X, p.Y
		}
	}
}
