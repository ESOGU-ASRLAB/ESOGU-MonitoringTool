import React from 'react';
import { Anchor, Callout, DocSidebar, SpecTable } from './docKit';

const sections = [
  { id: 'select-a-workcell', title: 'Select a workcell' },
  { id: 'kinematics-and-contacts', title: 'Kinematics and contacts' },
  { id: 'rapier', title: 'Rapier physics analysis' },
  { id: 'technologies', title: 'Technologies used' },
  { id: 'how-it-works', title: 'How it works' },
  { id: 'runtime', title: 'Browser performance' },
];

function GridTable({ head, rows }) {
  return (
    <table className="doc-table is-grid">
      <thead>
        <tr>{head.map((h) => <th key={h}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((cells, i) => (
          <tr key={i}>
            {cells.map((cell, j) => <td key={j}>{cell}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function RobotKinematics() {
  return (
    <div className="doc-page" lang="en">
      <DocSidebar label="Robot Kinematics" sections={sections} />
      <article className="doc-content">
        <header className="doc-hero">
          <p className="doc-kicker">MATISSE IFARLAB-EDIH Monitoring Tool</p>
          <h1>Robot Kinematics</h1>
          <p className="doc-lead">
            Inspect robot motion and see which parts come into contact in the selected workcell.
            The panel shows joint values, tool position and results from the current pose in the digital twin.
          </p>
          <ul className="doc-hero-tags" aria-label="At a glance">
            <li>Three.js</li>
            <li>three-mesh-bvh</li>
            <li>Rapier WebAssembly</li>
            <li>Web Workers</li>
          </ul>
          <p><a href="/">Open the digital twin</a></p>
        </header>

        <Anchor id="select-a-workcell">Select a workcell</Anchor>
        <ol>
          <li>Find the transparent <strong>Robot kinematics</strong> panel on the upper right of the factory view. It opens by default.</li>
          <li>Choose a workcell in the panel or on the factory map. You can also select a robot in the scene.</li>
          <li>Expand a robot row to see its joint or axis values, rail position and tool-centre point (TCP). The gantry rows show the camera mount in place of the TCP.</li>
        </ol>
        <p>
          Rotary joints are shown in degrees. Linear axes, rail positions and scene coordinates are
          shown in millimetres. The live monitoring cell shows the telemetry status for each arm.
          The demonstration cells use simulated poses.
        </p>

        <Anchor id="kinematics-and-contacts">Kinematics and contacts</Anchor>
        <p>
          The scene scan checks CAD surfaces for intersections and gaps up to 20 mm.
          It covers robot parts and supported workcell equipment. Designed contacts, such as the
          mounted robot base against its rail, are excluded.
        </p>
        <SpecTable rows={[
          ['Contact', 'The checked surfaces intersect at the sampled pose.'],
          ['Near', 'The checked surfaces have a gap of up to 20 mm.'],
          ['No contact', 'The scan found neither an intersection nor a gap within the threshold.'],
        ]} />
        <p>
          Open <strong>Recent contacts</strong> to see which parts touched, when they were detected
          and the robot pose at detection. Brief contacts can fall between samples.
        </p>

        <Anchor id="rapier">Rapier physics analysis</Anchor>
        <p>
          Rapier WebAssembly starts automatically for <strong>Door assembly</strong> when the factory loads.
          Use <strong>Stop physics analysis</strong> to pause it, or choose another workcell to review its results.
          Rapier uses approximate collision shapes to report the clearance or overlap between parts and the contact location in
          scene coordinates. These are estimates from the model at sampled poses. The panel is intended
          for reviewing the digital twin.
        </p>

        <Anchor id="technologies">Technologies used</Anchor>
        <p>
          All kinematic sampling, surface-distance checks and physics contact queries run directly inside
          the visitor&apos;s browser, keeping the UI and 3D render loop responsive without an external simulation backend.
        </p>
        <GridTable
          head={['Layer', 'Technology', 'Role in Robot Kinematics']}
          rows={[
            ['3D scene & forward kinematics', <><code>three</code> (r169), <code>@react-three/fiber</code></>, 'Maintains the UR10e, Kawasaki RS005L, linear rail and 5-axis gantry kinematic hierarchies and updates world transform matrices every frame.'],
            ['UI state & formatting', <><code>React 18</code> (<code>useSyncExternalStore</code>), <code>Intl</code></>, 'Subscribes the Robot kinematics overlay to external collision and physics stores cleanly without coupling React re-renders to the 60 Hz canvas loop.'],
            ['Exact CAD surface distance', <><code>three-mesh-bvh</code> (v0.7.8)</>, 'Builds Bounding Volume Hierarchies (MeshBVH) on robot link and obstacle triangle meshes for exact intersection (bvhcast) and triangle-to-triangle proximity up to 20 mm.'],
            ['Physics contact solver', <><code>@dimforge/rapier3d-compat</code> (v0.12.0 WASM)</>, 'Runs a zero-gravity WebAssembly physics world with convex hull and trimesh colliders to report signed overlap/clearance distances and world contact coordinates.'],
            ['Background workers', <>Web Workers, Transferable <code>ArrayBuffer</code>s</>, 'Isolates BVH building, surface-distance queries and Rapier stepping on off-main-thread workers (lazy-loaded webpack chunks) using zero-copy geometry transfers.'],
            ['Live & simulated telemetry', <>Server-Sent Events (<code>EventSource</code>), MongoDB</>, 'Streams live joint angles (degrees) and rail positions (metres) for the monitoring station, while demo and inspection cells run deterministic kinematics.'],
          ]}
        />

        <Anchor id="how-it-works">How it works</Anchor>
        <p>
          Two independent analysis engines inspect the exact same workcell pose sampled from the live 3D scene
          every 0.2 s (5 Hz) inside <code>SceneCollisionSampler</code>:
        </p>
        <ol>
          <li>
            <strong>Scene traversal &amp; forward kinematics:</strong> On each sample tick, <code>collectCollisionCell</code>{' '}
            walks the selected workcell subtree, reads joint/axis vectors and rail offsets, and resolves the TCP (or
            gantry <code>camera-mount</code>) world position from Three.js <code>matrixWorld</code> transforms.
          </li>
          <li>
            <strong>Broad-phase AABB culling &amp; zero-copy geometry caching:</strong> <code>createCollisionCapture</code>{' '}
            filters candidate part pairs using world axis-aligned bounding boxes (<code>boundsGapSquared &lt;= (20 mm)²</code>)
            and exempts designed contacts (adjacent joints, wrist/flange tool assemblies, link 0 on its linear rail, and
            fastening tools touching fittings). Vertex and index buffers are transferred once per geometry + scale key;
            subsequent samples send only compact translation vectors and quaternions.
          </li>
          <li>
            <strong>Exact CAD mesh proximity (<code>three-mesh-bvh</code>):</strong> <code>robotMeshCollision.worker.js</code>{' '}
            constructs a <code>MeshBVH</code> per transferred mesh. Stationary part pairs with unchanged relative transforms
            reuse cached distances; moving pairs run <code>bvhcast</code> (for 0 mm contact) and hierarchical{' '}
            <code>shapecast</code> with <code>ExtendedTriangle.distanceToTriangle</code> (up to 20 mm).
          </li>
          <li>
            <strong>Rapier WebAssembly contact queries:</strong> In parallel, <code>robotPhysics.worker.js</code> loads
            Rapier WASM and populates a zero-gravity <code>RAPIER.World</code> using <code>convexHull</code> colliders
            for dynamic robot links and <code>trimesh</code> colliders for static obstacles and gantry rails. Updating
            prescribed collider poses via <code>setTranslation</code> / <code>setRotation</code>, it queries{' '}
            <code>contactCollider</code> to return signed mm distance (negative overlap, zero contact, positive gap)
            and the contact midpoint in scene mm coordinates (top 12 pairs sorted by tightest clearance).
          </li>
          <li>
            <strong>Snapshot &amp; contact history publishing:</strong> Results are published back to{' '}
            <code>createCollisionMonitor</code> and <code>createPhysicsAnalysis</code>, where React&apos;s{' '}
            <code>useSyncExternalStore</code> updates the expandable robot rows, status badges, and edge-triggered{' '}
            <strong>Recent contacts</strong> log (retaining the latest 16 contact events with pose snapshots).
          </li>
        </ol>
        <Callout title="Inspection scope and engineering limits">
          Both engines evaluate sampled scene poses rather than continuous swept trajectories, so very brief contacts
          can fall between 200 ms samples. Rapier convex-hull colliders approximate concave STL/GLB geometry, whereas the{' '}
          <code>three-mesh-bvh</code> scan queries exact triangle surfaces.
        </Callout>

        <Anchor id="runtime">Browser performance</Anchor>
        <p>
          A background worker scans only the selected workcell, and each frame drops no new sample while a previous
          worker query is still pending so work never queues up on slower devices. Clearing the workcell selection or
          collapsing the panel terminates the mesh-collision worker, and toggling <strong>Stop physics analysis</strong>{' '}
          disposes the Rapier WebAssembly world immediately. Unreferenced geometry buffers expire automatically after
          inactivity, and all calculations run locally on the visitor&apos;s device with no additional server.
        </p>
      </article>
    </div>
  );
}
