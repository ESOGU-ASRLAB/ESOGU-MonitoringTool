import React from 'react';
import { Anchor, DocSidebar, SpecTable } from './docKit';

const sections = [
  { id: 'select-a-workcell', title: 'Select a workcell' },
  { id: 'kinematics-and-contacts', title: 'Kinematics and contacts' },
  { id: 'rapier', title: 'Rapier physics analysis' },
  { id: 'runtime', title: 'Browser performance' },
];

export default function RobotKinematics() {
  return (
    <div className="doc-page" lang="en">
      <DocSidebar label="Robot Kinematics" sections={sections} />
      <article className="doc-content">
        <header className="doc-hero">
          <h1>Robot Kinematics</h1>
          <p className="doc-lead">
            Inspect robot motion and see which parts come into contact in the selected workcell.
            The panel shows joint values, tool position and results from the current pose in the digital twin.
          </p>
          <a href="/">Open the digital twin</a>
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

        <Anchor id="runtime">Browser performance</Anchor>
        <p>
          A background worker scans only the selected workcell. Clearing the selection or closing the
          panel stops the scan. Rapier runs in its own worker while physics analysis is enabled. The calculations run on
          the visitor’s device and require no additional server.
        </p>
      </article>
    </div>
  );
}
