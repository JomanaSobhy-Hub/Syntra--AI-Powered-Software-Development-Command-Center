import { Link } from 'react-router-dom'
import { Panel, Empty } from './ui.jsx'

export default function NoRun({ what = 'This view' }) {
  return (
    <Panel>
      <Empty
        title="No active run"
        body={`${what} fills in as soon as a project is running. Start one from the Command Center and come back.`}
        action={
          <Link to="/" className="btn btn-primary mt-2">
            Open Command Center
          </Link>
        }
      />
    </Panel>
  )
}
