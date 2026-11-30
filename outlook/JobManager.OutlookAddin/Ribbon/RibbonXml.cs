namespace JobManager.OutlookAddin.Ribbon;

internal static class RibbonXml
{
    public const string ExplorerRibbon = "Microsoft.Outlook.Explorer";
    public const string ReadMailRibbon = "Microsoft.Outlook.Mail.Read";

    public static string? For(string ribbonId, bool customIcon)
    {
        string image = customIcon ? "getImage=\"GetImage\"" : "imageMso=\"Forward\"";
        const string Tip = "screentip=\"Attach to Job Manager\" "
            + "supertip=\"Sends a copy of the selected mail to Job Manager. "
            + "The mail stays in your mailbox.\"";

        if (ribbonId == ExplorerRibbon)
        {
            return $"""
                <customUI
                  xmlns="http://schemas.microsoft.com/office/2009/07/customui">
                  <ribbon>
                    <tabs>
                      <tab idMso="TabMail">
                        <group id="JobManagerGroup" label="Job Manager">
                          <button id="JobManagerAttachRibbon"
                            label="Attach to Job Manager"
                            size="large" onAction="OnAttach" {image} {Tip} />
                        </group>
                      </tab>
                    </tabs>
                  </ribbon>
                  <contextMenus>
                    <contextMenu idMso="ContextMenuMailItem">
                      <button id="JobManagerAttachContext"
                        label="Job Manager: Attach"
                        onAction="OnAttach" {image} />
                    </contextMenu>
                    <contextMenu idMso="ContextMenuMultipleItems">
                      <button id="JobManagerAttachContextMultiple"
                        label="Job Manager: Attach"
                        onAction="OnAttach" {image} />
                    </contextMenu>
                  </contextMenus>
                </customUI>
                """;
        }

        if (ribbonId == ReadMailRibbon)
        {
            return $"""
                <customUI
                  xmlns="http://schemas.microsoft.com/office/2009/07/customui">
                  <ribbon>
                    <tabs>
                      <tab idMso="TabReadMessage">
                        <group id="JobManagerReadGroup" label="Job Manager">
                          <button id="JobManagerAttachRead"
                            label="Attach to Job Manager"
                            size="large" onAction="OnAttach" {image} {Tip} />
                        </group>
                      </tab>
                    </tabs>
                  </ribbon>
                </customUI>
                """;
        }

        return null;
    }
}
