import { Link, type LinkProps } from 'react-router-dom';
import { scopeTo, useWorkspace } from '../lib/workspace';

export function WorkspaceLink({ to, ...props }: LinkProps) {
  const { base } = useWorkspace();
  return <Link {...props} to={scopeTo(to, base)} />;
}
