/* eslint-env mocha */

const { Physics, PlayerState } = require('prismarine-physics')
const { Vec3 } = require('vec3')
const expect = require('expect')

// A sneaking player stays on its block where nothing within a step down would hold it up past the edge. What counts is
// the shapes under the player, not whether the cell there has a block: an open trapdoor is a thin plate at one side.
//
// The player sneaks east for four seconds off the end of a strip of stone, whose edge is at x=1, over a row of the
// block given. Returns how far past the edge its middle came. A player on the edge stands up to 0.3 past it.
function sneakOnto (version, name, properties, { row = 60 } = {}) {
  const mcData = require('minecraft-data')(version)
  const Block = require('prismarine-block')(version)
  const legacy = !mcData.isNewerOrEqualTo('1.13')
  const make = (name, properties) => legacy ? new Block(mcData.blocksByName[name].id, 0, properties) : Block.fromProperties(name, properties, 0)
  const world = {
    getBlock: (pos) => {
      const at = pos.floored()
      let b
      if (at.y === 60 && at.x <= 0) b = new Block(mcData.blocksByName.stone.id, 0, 0)
      else if (name && at.y === row && at.x > 0) b = make(name, properties)
      else b = new Block(mcData.blocksByName.air.id, 0, 0)
      b.position = at
      return b
    }
  }
  const physics = Physics(mcData, world)
  const player = {
    entity: {
      position: new Vec3(0.5, 61, 0.5),
      velocity: new Vec3(0, 0, 0),
      onGround: true,
      isInWater: false,
      isInLava: false,
      isInWeb: false,
      isCollidedHorizontally: false,
      isCollidedVertically: false,
      elytraFlying: false,
      yaw: -Math.PI / 2,
      pitch: 0,
      effects: {}
    },
    jumpTicks: 0,
    jumpQueued: false,
    fireworkRocketDuration: 0,
    version,
    inventory: { slots: [] }
  }
  const controls = { forward: true, back: false, left: false, right: false, jump: false, sprint: false, sneak: true }
  for (let tick = 0; tick < 80; tick++) physics.simulatePlayer(new PlayerState(player, controls), world).apply(player)
  return player.entity.position.x - 1
}

const held = { min: 0.2, max: 0.3 }
function expectHeld (past) {
  expect(past).toBeGreaterThan(held.min)
  expect(past).toBeLessThanOrEqual(held.max)
}

describe('Sneaking at an edge', () => {
  const trapdoor = (facing) => ({ facing, half: 'bottom', open: true, powered: false, waterlogged: false })

  for (const version of ['1.16.5', '1.20.4', '1.21.4', '26.1']) {
    describe(version, () => {
      it('holds the player over a drop', () => {
        expectHeld(sneakOnto(version, null))
      })

      it('holds the player at open trapdoors level with the floor, whose plates it is not over', () => {
        expectHeld(sneakOnto(version, 'oak_trapdoor', trapdoor('north'))) // the plate at the south side
        expectHeld(sneakOnto(version, 'oak_trapdoor', trapdoor('west'))) // the plate at the far side
      })

      it('lets the player out over the plate of an open trapdoor, and holds it past that', () => {
        const past = sneakOnto(version, 'oak_trapdoor', trapdoor('east')) // the plate against the strip, 3/16 thick
        expect(past).toBeGreaterThan(0.3)
        expect(past).toBeLessThanOrEqual(0.3 + 3 / 16)
      })

      it('holds the player over a drop of more than a step onto a low block', () => {
        expectHeld(sneakOnto(version, 'white_carpet', {}))
        expectHeld(sneakOnto(version, 'daylight_detector', { inverted: false, power: 0 })) // 0.625 down
      })

      it('lets the player down a step, and on over a floor', () => {
        expect(sneakOnto(version, 'stone_slab', { type: 'bottom', waterlogged: false })).toBeGreaterThan(1)
        expect(sneakOnto(version, 'magma_block', {})).toBeGreaterThan(1)
      })
    })
  }

  it('holds the player over a drop of a whole block and more before 1.11, and of more than a step since', () => {
    for (const version of ['1.8.8', '1.9.4', '1.10.2']) {
      expectHeld(sneakOnto(version, null))
      expect(sneakOnto(version, 'carpet', 0)).toBeGreaterThan(1)
    }
    for (const version of ['1.11.2', '1.12.2']) expectHeld(sneakOnto(version, 'carpet', 0))
  })

  // A sneaking player who has just come off the end of the strip with a run's speed, over a lantern whose top is less
  // than a step down. The lantern is 0.375 across, so a player on it stands up to 1.9875.
  function runOffOnto (version, ticks, { jump = false, blocks = true } = {}) {
    const mcData = require('minecraft-data')(version)
    const Block = require('prismarine-block')(version)
    const world = {
      getBlock: (pos) => {
        const at = pos.floored()
        const b = at.y === 60 && at.x <= 0
          ? new Block(mcData.blocksByName.stone.id, 0, 0)
          : blocks && at.y === 60 && at.x === 1
            ? Block.fromProperties('lantern', { hanging: false, waterlogged: false }, 0)
            : new Block(mcData.blocksByName.air.id, 0, 0)
        b.position = at
        return b
      }
    }
    const physics = Physics(mcData, world)
    const player = {
      entity: {
        position: new Vec3(1.29, 61, 0.5),
        velocity: new Vec3(0.36, 0, 0),
        onGround: true,
        isInWater: false,
        isInLava: false,
        isInWeb: false,
        isCollidedHorizontally: false,
        isCollidedVertically: false,
        elytraFlying: false,
        yaw: -Math.PI / 2,
        pitch: 0,
        effects: {}
      },
      jumpTicks: 0,
      jumpQueued: false,
      fireworkRocketDuration: 0,
      version,
      inventory: { slots: [] }
    }
    const controls = { forward: false, back: false, left: false, right: false, jump, sprint: false, sneak: true }
    for (let tick = 0; tick < ticks; tick++) physics.simulatePlayer(new PlayerState(player, controls), world).apply(player)
    return player.entity.position
  }

  it('holds a player already falling, over what is still within a step of where it stood, since 1.16', () => {
    for (const version of ['1.16.5', '1.17.1', '1.20.4', '1.21.4', '26.1']) {
      const { x, y } = runOffOnto(version, 20)
      expect(x).toBeLessThanOrEqual(1.9876)
      expect(y).toBeGreaterThan(60.4)
    }
    for (const version of ['1.14.4', '1.15.2']) expect(runOffOnto(version, 20).y).toBeLessThan(60)
  })

  it('lets a player jump out over an edge since 1.21', () => {
    expect(runOffOnto('1.20.4', 1, { jump: true, blocks: false }).x).toBeLessThanOrEqual(1.3)
    for (const version of ['1.21.4', '26.1']) expect(runOffOnto(version, 1, { jump: true, blocks: false }).x).toBeCloseTo(1.65, 2)
  })
})
