/* eslint-env mocha */

const { Physics, PlayerState } = require('prismarine-physics')
const { Vec3 } = require('vec3')
const expect = require('expect')

// The player's box by its pose. Since 1.14 crouching is 1.5 high and stays so while standing
// does not fit, and a player with no room to crouch crawls (0.6). From 1.9 to 1.13 sneaking is
// 1.65 high and stays so while 1.8 does not fit. 1.8 has no smaller box.

/** Stone floor at y 60; from x 2 to 5, a slab at y 62 (the gap under a top slab is 1.5 high). */
function world (version, ceiling = 'top') {
  const mcData = require('minecraft-data')(version)
  const Block = require('prismarine-block')(version)
  // Before 1.13 a state is the id and the metadata: 8 for a top slab
  const legacy = mcData.blocksByName.stone.minStateId === undefined
  const stone = legacy ? mcData.blocksByName.stone.id * 16 : mcData.blocksByName.stone.defaultState
  const air = legacy ? 0 : mcData.blocksByName.air.defaultState
  const slab = legacy ? mcData.blocksByName.stone_slab.id * 16 + (ceiling === 'top' ? 8 : 0) : Block.fromString(`minecraft:stone_slab[type=${ceiling}]`, 0).stateId
  return {
    mcData,
    getBlock: (pos) => {
      let stateId = air
      if (pos.y === 60) stateId = stone
      else if (pos.y === 62 && pos.x >= 2 && pos.x <= 5) stateId = slab
      const block = Block.fromStateId(stateId, 0)
      block.position = pos
      return block
    }
  }
}

function player (mcData, x) {
  return {
    entity: {
      position: new Vec3(x, 61, 0.5),
      velocity: new Vec3(0, 0, 0),
      onGround: true,
      isInWater: false,
      isInLava: false,
      isInWeb: false,
      isCollidedHorizontally: false,
      isCollidedVertically: false,
      elytraFlying: false,
      yaw: -Math.PI / 2, // towards +x
      pitch: 0,
      effects: {}
    },
    jumpTicks: 0,
    jumpQueued: false,
    version: mcData.version.minecraftVersion,
    inventory: { slots: [] }
  }
}

/** Walks east for `ticks` ticks, sneaking while `sneak(tick)`; the last state. */
function walk (version, ticks, sneak, startX = 0.5, ceiling) {
  const w = world(version, ceiling)
  const physics = Physics(w.mcData, w)
  const bot = player(w.mcData, startX)
  const controls = { forward: true, back: false, left: false, right: false, jump: false, sprint: false, sneak: false }
  let state
  for (let i = 0; i < ticks; i++) {
    controls.sneak = sneak(i, bot.entity)
    state = new PlayerState(bot, controls)
    physics.simulatePlayer(state, w).apply(bot)
  }
  return bot.entity
}

describe('crouching box', () => {
  for (const version of ['1.16.5', '1.20.4', '1.21.4']) {
    it(`${version}: sneaks into a 1.5 gap, stays crouched in it without the key, and stands up past it`, () => {
      // In, sneaking until the box is under the slab
      let e = walk(version, 60, (i, e) => e.position.x < 2)
      expect(e.position.x).toBeGreaterThan(2.3)
      expect(e.isCrouching).toBe(true)
      // Without the key the low ceiling keeps the pose until the box is out from under it
      e = walk(version, 200, (i, e) => e.position.x < 2)
      expect(e.position.x).toBeGreaterThan(6.3)
      expect(e.isCrouching).toBe(false)
    })

    it(`${version}: walks into the gap standing only as far as its face`, () => {
      const e = walk(version, 40, () => false)
      expect(e.position.x).toBeCloseTo(1.7, 5)
      expect(e.isCrouching).toBe(false)
    })

    it(`${version}: crawls where the gap is lower than crouching`, () => {
      // A player put under a bottom slab (1.0 high)
      const w = world(version, 'bottom')
      const physics = Physics(w.mcData, w)
      const bot = player(w.mcData, 3.5)
      const state = new PlayerState(bot, { forward: false, back: false, left: false, right: false, jump: false, sprint: false, sneak: false })
      physics.simulatePlayer(state, w).apply(bot)
      expect(bot.entity.isCrawling).toBe(true)
      expect(bot.entity.isCrouching).toBe(false)
    })
  }

  it('1.12.2: sneaking is 1.65 high, so a 1.5 gap is not entered', () => {
    const e = walk('1.12.2', 60, () => true)
    expect(e.position.x).toBeLessThan(1.71)
    expect(e.isCrouching).toBe(true)
  })

  it('1.8.8: sneaking keeps the 1.8 box', () => {
    const e = walk('1.8.8', 60, () => true)
    expect(e.position.x).toBeLessThan(1.71)
    expect(e.isCrouching ?? false).toBe(false)
  })
})
