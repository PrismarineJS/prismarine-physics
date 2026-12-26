/* eslint-env mocha */
const { Physics, PlayerState } = require('prismarine-physics')
const { Vec3 } = require('vec3')
const expect = require('expect')

// A world of stone below y = 50, then `layout(pos)` (a block name or undefined for air)
function makeWorld (version, layout) {
  const data = require('minecraft-data')(version)
  const Block = require('prismarine-block')(version)
  const world = {
    getBlock: (pos) => {
      const name = pos.y < 50 ? 'stone' : (layout(pos) ?? 'air')
      const b = new Block(data.blocksByName[name].id, 0, 0)
      b.position = pos
      return b
    }
  }
  return { data, world, physics: Physics(data, world) }
}

function makePlayer (version, pos) {
  return {
    entity: {
      position: pos,
      velocity: new Vec3(0, 0, 0),
      onGround: false,
      isInWater: false,
      isInLava: false,
      isInWeb: false,
      isCollidedHorizontally: false,
      isCollidedVertically: false,
      elytraFlying: false,
      yaw: Math.PI, // face +z
      pitch: 0,
      effects: {}
    },
    jumpTicks: 0,
    jumpQueued: false,
    fireworkRocketDuration: 0,
    version,
    inventory: { slots: [] }
  }
}

const NONE = { forward: false, back: false, left: false, right: false, jump: false, sprint: false, sneak: false }

function tick (physics, world, player, controls) {
  const before = player.entity.position.clone()
  physics.simulatePlayer(new PlayerState(player, { ...NONE, ...controls }), world).apply(player)
  return player.entity.position.minus(before)
}

const deepWater = (pos) => pos.y < 70 ? 'water' : undefined
const SWIMMING_VERSIONS = ['1.13.2', '1.16.5', '1.20.4', '1.21.6', '26.1']

describe('Swimming', () => {
  it('swims at the sprint drag of 0.9 once the eyes are under water', () => {
    for (const version of SWIMMING_VERSIONS) {
      const { world, physics } = makeWorld(version, deepWater)
      const sprinter = makePlayer(version, new Vec3(0.5, 60, 0.5))
      const walker = makePlayer(version, new Vec3(0.5, 60, 0.5))
      // The first tick reads the eye test of the tick before, which has not run yet, so the sprint starts on the second
      tick(physics, world, sprinter, { forward: true, sprint: true })
      expect(sprinter.entity.isSprinting).toBe(false)
      tick(physics, world, sprinter, { forward: true, sprint: true })
      expect(sprinter.entity.isSprinting).toBe(true)
      expect(sprinter.entity.isSwimming).toBe(false)
      tick(physics, world, sprinter, { forward: true, sprint: true })
      expect(sprinter.entity.isSwimming).toBe(true)
      let sprintMove, walkMove
      for (let i = 0; i < 60; i++) {
        sprintMove = tick(physics, world, sprinter, { forward: true, sprint: true })
        walkMove = tick(physics, world, walker, { forward: true })
      }
      // Steady speed: acceleration 0.02 * 0.98 input over (1 - drag)
      expect(sprintMove.z).toBeCloseTo(0.0196 / (1 - Math.fround(0.9)), 3)
      expect(walkMove.z).toBeCloseTo(0.0196 / (1 - 0.8), 3)
      expect(walker.entity.isSprinting).toBe(false)
    }
  })

  it('does not start or keep a sprint in water with the eyes above it', () => {
    // One block of water on a stone floor: the feet are in it, the eyes are not
    const shallow = (pos) => pos.y === 50 && pos.z >= 3 ? 'water' : undefined
    for (const version of SWIMMING_VERSIONS) {
      const { world, physics } = makeWorld(version, shallow)
      const player = makePlayer(version, new Vec3(0.5, 50, 0.5))
      player.entity.onGround = true
      tick(physics, world, player, { forward: true, sprint: true })
      expect(player.entity.isSprinting).toBe(true)
      let ticks = 0
      while (!player.entity.isInWater && ticks++ < 40) tick(physics, world, player, { forward: true, sprint: true })
      expect(player.entity.isInWater).toBe(true)
      tick(physics, world, player, { forward: true, sprint: true })
      expect(player.entity.isSprinting).toBe(false)
      tick(physics, world, player, { forward: true, sprint: true })
      expect(player.entity.isSprinting).toBe(false)
    }
  })

  it('keeps sprinting in shallow water before 1.13', () => {
    const shallow = (pos) => pos.y === 50 ? 'water' : undefined
    const { world, physics } = makeWorld('1.12.2', shallow)
    const player = makePlayer('1.12.2', new Vec3(0.5, 50, 0.5))
    player.entity.onGround = true
    for (let i = 0; i < 3; i++) tick(physics, world, player, { forward: true, sprint: true })
    expect(player.entity.isInWater).toBe(true)
    expect(player.entity.isSprinting).toBe(true)
  })

  it('keeps a swim while the eyes come out at the surface, and ends it out of the water', () => {
    for (const version of SWIMMING_VERSIONS) {
      const { world, physics } = makeWorld(version, deepWater)
      const player = makePlayer(version, new Vec3(0.5, 60, 0.5))
      for (let i = 0; i < 4; i++) tick(physics, world, player, { forward: true, sprint: true })
      expect(player.entity.isSwimming).toBe(true)
      // Feet in the top block of water, eyes in the air above the surface (69 + 8/9)
      player.entity.position = new Vec3(0.5, 69.2, player.entity.position.z)
      for (let i = 0; i < 3; i++) tick(physics, world, player, { forward: true, sprint: true })
      expect(player.entity.isEyeInWater).toBe(false)
      expect(player.entity.isSwimming).toBe(true)
      expect(player.entity.isSprinting).toBe(true)
      // Out of the water altogether
      player.entity.position = new Vec3(0.5, 80, player.entity.position.z)
      player.entity.velocity = new Vec3(0, 0, 0)
      tick(physics, world, player, { forward: true, sprint: true })
      tick(physics, world, player, { forward: true, sprint: true })
      expect(player.entity.isSwimming).toBe(false)
    }
  })

  it('stops a swim when the forward input ends off the ground, unless sneaking', () => {
    const { world, physics } = makeWorld('1.21.6', deepWater)
    const player = makePlayer('1.21.6', new Vec3(0.5, 60, 0.5))
    for (let i = 0; i < 4; i++) tick(physics, world, player, { forward: true, sprint: true })
    expect(player.entity.isSwimming).toBe(true)
    tick(physics, world, player, { sprint: true, sneak: true })
    expect(player.entity.isSprinting).toBe(true)
    tick(physics, world, player, { sprint: true })
    expect(player.entity.isSprinting).toBe(false)
  })

  it('lets sneaking start a sprint under water from 1.14 on', () => {
    for (const [version, starts] of [['1.13.2', false], ['1.16.5', true], ['26.1', true]]) {
      const { world, physics } = makeWorld(version, deepWater)
      const player = makePlayer(version, new Vec3(0.5, 60, 0.5))
      tick(physics, world, player, { forward: true, sneak: true, sprint: true })
      tick(physics, world, player, { forward: true, sneak: true, sprint: true })
      expect(player.entity.isSprinting).toBe(starts)
    }
  })

  describe('eye test', () => {
    // Water at y = 50 and 51 on the stone below: the surface is at 51 + 8/9
    const surface = 51 + 8 / 9
    const pool = (pos) => (pos.y === 50 || pos.y === 51) ? 'water' : undefined
    function eyesInWater (version, eyeY, layout = pool) {
      const { world, physics } = makeWorld(version, layout)
      const player = makePlayer(version, new Vec3(0.5, eyeY - 1.62, 0.5))
      tick(physics, world, player, {})
      return player.entity.isEyeInWater
    }

    it('counts the eyes under the surface on every version', () => {
      for (const version of SWIMMING_VERSIONS) expect(eyesInWater(version, surface - 0.05)).toBe(true)
    })

    it('counts eyes just above the surface as wet until 1.20.4, and dry from 1.20.5', () => {
      // 1.13 to 1.15 raise the surface by 0.11111111, 1.16 to 1.20.4 lower the eyes by as much
      for (const [version, wet] of [['1.13.2', true], ['1.15.2', true], ['1.16.5', true], ['1.20.4', true], ['1.20.6', false], ['1.21.6', false], ['26.1', false]]) {
        expect([version, eyesInWater(version, surface + 0.05)]).toEqual([version, wet])
      }
    })

    it('treats a source under a solid block as a full block from 26.1', () => {
      const covered = (pos) => (pos.y === 50 || pos.y === 51) ? 'water' : pos.y === 52 ? 'stone' : undefined
      expect(eyesInWater('26.1', surface + 0.05, covered)).toBe(true)
      expect(eyesInWater('1.21.6', surface + 0.05, covered)).toBe(false)
    })
  })
})
