/* eslint-env mocha */

const { Physics, PlayerState } = require('prismarine-physics')
const { Vec3 } = require('vec3')
const expect = require('expect')

// Metadata before 1.13: ladder 2 faces north; trapdoor 0 is closed and 4 open, both facing north.
function blocks (version, Block, trapdoorName, open) {
  const mcData = require('minecraft-data')(version)
  if (mcData.isNewerOrEqualTo('1.13')) {
    return {
      ladder: Block.fromProperties('ladder', { facing: 'north', waterlogged: false }, 0),
      trapdoor: Block.fromProperties(trapdoorName, { facing: 'north', half: 'bottom', open, powered: false, waterlogged: false }, 0)
    }
  }
  return {
    ladder: new Block(mcData.blocksByName.ladder.id, 0, 2),
    trapdoor: new Block(mcData.blocksByName[trapdoorName].id, 0, open ? 4 : 0)
  }
}

// A trapdoor at y=61 over a ladder at y=60, both facing north. The player moves
// east through the trapdoor's block for one tick; a climbable block caps the move at 0.15.
function moveThroughTrapdoor (version, trapdoorName, open) {
  const mcData = require('minecraft-data')(version)
  const Block = require('prismarine-block')(version)
  const { ladder, trapdoor } = blocks(version, Block, trapdoorName, open)
  const air = mcData.blocksByName.air.id

  const world = {
    getBlock: (pos) => {
      const at = pos.floored()
      let b
      if (at.x === 0 && at.z === 0 && at.y === 61) b = new Block(trapdoor.type, 0, trapdoor.metadata, trapdoor.stateId)
      else if (at.x === 0 && at.z === 0 && at.y === 60) b = new Block(ladder.type, 0, ladder.metadata, ladder.stateId)
      else b = new Block(air, 0, 0)
      b.position = at
      return b
    }
  }

  const physics = Physics(mcData, world)
  const controls = { forward: false, back: false, left: false, right: false, jump: false, sprint: false, sneak: false }
  const player = {
    entity: {
      position: new Vec3(0.5, 61.1875, 0.5),
      velocity: new Vec3(0.5, 0, 0),
      onGround: false,
      isInWater: false,
      isInLava: false,
      isInWeb: false,
      isCollidedHorizontally: false,
      isCollidedVertically: false,
      elytraFlying: false,
      yaw: 0,
      pitch: 0,
      effects: {}
    },
    jumpTicks: 0,
    jumpQueued: false,
    fireworkRocketDuration: 0,
    version,
    inventory: { slots: [] }
  }
  physics.simulatePlayer(new PlayerState(player, controls), world).apply(player)
  return player.entity.position.x - 0.5
}

describe('Trapdoor above a ladder', () => {
  const legacy = ['1.9.4', '1.10.2', '1.11.2', '1.12.2']
  for (const version of legacy) {
    for (const name of ['trapdoor', 'iron_trapdoor']) {
      it(`open ${name} is climbable in ${version}`, () => {
        expect(moveThroughTrapdoor(version, name, true)).toBeCloseTo(0.15)
      })
      it(`closed ${name} is not climbable in ${version}`, () => {
        expect(moveThroughTrapdoor(version, name, false)).toBeCloseTo(0.5)
      })
    }
  }

  it('open trapdoor is not climbable in 1.8.8', () => {
    expect(moveThroughTrapdoor('1.8.8', 'trapdoor', true)).toBeCloseTo(0.5)
  })

  for (const version of ['1.13.2', '1.16.5', '1.20.4']) {
    it(`open oak_trapdoor is climbable in ${version}`, () => {
      expect(moveThroughTrapdoor(version, 'oak_trapdoor', true)).toBeCloseTo(0.15)
    })
    it(`closed oak_trapdoor is not climbable in ${version}`, () => {
      expect(moveThroughTrapdoor(version, 'oak_trapdoor', false)).toBeCloseTo(0.5)
    })
  }
})
